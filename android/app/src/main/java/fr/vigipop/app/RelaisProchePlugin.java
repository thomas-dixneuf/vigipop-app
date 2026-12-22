package fr.vigipop.app;

import android.Manifest;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Telephony;
import android.telephony.SmsMessage;
import android.view.WindowManager;

import androidx.annotation.NonNull;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.google.android.gms.nearby.Nearby;
import com.google.android.gms.nearby.connection.AdvertisingOptions;
import com.google.android.gms.nearby.connection.ConnectionInfo;
import com.google.android.gms.nearby.connection.ConnectionLifecycleCallback;
import com.google.android.gms.nearby.connection.ConnectionResolution;
import com.google.android.gms.nearby.connection.ConnectionsClient;
import com.google.android.gms.nearby.connection.DiscoveredEndpointInfo;
import com.google.android.gms.nearby.connection.DiscoveryOptions;
import com.google.android.gms.nearby.connection.EndpointDiscoveryCallback;
import com.google.android.gms.nearby.connection.Payload;
import com.google.android.gms.nearby.connection.PayloadCallback;
import com.google.android.gms.nearby.connection.PayloadTransferUpdate;
import com.google.android.gms.nearby.connection.Strategy;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Relais entre téléphones proches (Bluetooth et Wi-Fi, sans Internet), par Google Nearby Connections, et lien
 * Bluetooth avec l'ordinateur de la mairie (LienMairie). Voir docs/RELAIS-BLUETOOTH.md.
 *
 * Ce plugin ne fait que TRANSPORTER des paquets (chaînes de texte). Toute la logique (paquets chiffrés, relais de
 * proche en proche, dépôt sur le serveur) reste dans l'app web : src/relais/.
 */
@CapacitorPlugin(
    name = "RelaisProche",
    permissions = {
        @Permission(alias = "bluetooth", strings = {
            Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_ADVERTISE, Manifest.permission.BLUETOOTH_CONNECT
        }),
        @Permission(alias = "wifi", strings = { Manifest.permission.NEARBY_WIFI_DEVICES }),
        @Permission(alias = "position", strings = {
            Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION
        }),
        // Déclarée seulement dans la version « passerelle » (src/passerelle), jamais dans celle du Play Store
        @Permission(alias = "sms", strings = { Manifest.permission.RECEIVE_SMS })
    }
)
public class RelaisProchePlugin extends Plugin {

    private static final String SERVICE_ID = "fr.vigipop.relais";
    // Celui des deux téléphones dont le nom est le plus grand attend ce délai avant de demander lui-même la connexion
    private static final long DELAI_SECOURS_MS = 8000;

    private ConnectionsClient client;
    private LienMairie mairie;
    private String nom = "";
    private boolean actif = false;
    private final Map<String, String> connectes = new HashMap<>();
    private final Map<String, String> noms = new HashMap<>();
    private final Set<String> enCours = new HashSet<>();
    private final Handler fil = new Handler(Looper.getMainLooper());

    @Override
    public void load() {
        client = Nearby.getConnectionsClient(getContext());
        mairie = new LienMairie(getContext(), new LienMairie.Ecoute() {
            @Override
            public void surLien(boolean relie) {
                JSObject e = new JSObject();
                e.put("relie", relie);
                notifyListeners("mairie", e);
            }

            @Override
            public void surTexte(String texte) {
                JSObject m = new JSObject();
                m.put("donnees", texte);
                notifyListeners("mairieMessage", m);
            }
        });
        lirePartage(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        lirePartage(intent);
    }

    // SMS partagé par un agent (« Partager » dans l'app Messages, puis vigiPop)
    private void lirePartage(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) return;
        String texte = intent.getStringExtra(Intent.EXTRA_TEXT);
        if (texte == null || texte.trim().isEmpty()) return;
        // Lu une seule fois
        intent.setAction(Intent.ACTION_MAIN);
        JSObject m = new JSObject();
        m.put("texte", texte.length() > 1600 ? texte.substring(0, 1600) : texte);
        notifyListeners("partage", m, true);
    }

    // vigiPop n'apparaît dans « Partager » que sur le téléphone d'un agent relié à l'ordinateur
    private void accepterPartage(boolean oui) {
        getContext().getPackageManager().setComponentEnabledSetting(
            new ComponentName(getContext(), "fr.vigipop.app.PartageSms"),
            oui ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED : PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
            PackageManager.DONT_KILL_APP
        );
    }

    // ─── Version « passerelle » : SMS d'aide écrits par vigiPop, lus sans intervention ───

    private boolean passerelle() {
        try {
            String[] liste = getContext().getPackageManager()
                .getPackageInfo(getContext().getPackageName(), PackageManager.GET_PERMISSIONS).requestedPermissions;
            return liste != null && java.util.Arrays.asList(liste).contains(Manifest.permission.RECEIVE_SMS);
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        }
    }

    private BroadcastReceiver lecteurSms;

    private boolean ecouterSms() {
        if (!passerelle() || getPermissionState("sms") != PermissionState.GRANTED) return false;
        if (lecteurSms != null) return true;
        lecteurSms = new BroadcastReceiver() {
            @Override
            public void onReceive(Context contexte, Intent intent) {
                SmsMessage[] morceaux = Telephony.Sms.Intents.getMessagesFromIntent(intent);
                if (morceaux == null || morceaux.length == 0) return;
                StringBuilder texte = new StringBuilder();
                for (SmsMessage m : morceaux) if (m != null && m.getMessageBody() != null) texte.append(m.getMessageBody());
                // Les autres SMS ne sont ni gardés ni transmis
                if (!texte.toString().trim().toUpperCase(java.util.Locale.ROOT).startsWith("VIGIPOP ")) return;
                JSObject e = new JSObject();
                e.put("texte", texte.length() > 1600 ? texte.substring(0, 1600) : texte.toString());
                e.put("de", morceaux[0] == null ? "" : morceaux[0].getOriginatingAddress());
                notifyListeners("sms", e, true);
            }
        };
        // Exporté : le message vient du système ; la permission d'émission empêche une autre app d'en inventer
        ContextCompat.registerReceiver(getContext(), lecteurSms, new IntentFilter(Telephony.Sms.Intents.SMS_RECEIVED_ACTION),
            Manifest.permission.BROADCAST_SMS, fil, ContextCompat.RECEIVER_EXPORTED);
        // Téléphone posé et branché à côté de l'ordinateur : l'écran reste allumé, Android ne met pas l'app en sommeil
        getActivity().runOnUiThread(() -> getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON));
        return true;
    }

    private void arreterSms() {
        if (lecteurSms == null) return;
        getContext().unregisterReceiver(lecteurSms);
        lecteurSms = null;
        getActivity().runOnUiThread(() -> getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON));
    }

    // Relais ou liaison avec l'ordinateur : un même service garde l'app active ; il s'arrête avec le dernier des deux
    private boolean mairieOuverte = false;

    private void reglerService() {
        Intent service = new Intent(getContext(), RelaisService.class);
        if (!actif && !mairieOuverte) {
            getContext().stopService(service);
            return;
        }
        // Sans ce service, Android gèle l'app en arrière-plan
        try {
            ContextCompat.startForegroundService(getContext(), service);
        } catch (RuntimeException e) {
            journal("Relais limité à l'app ouverte : " + e.getMessage());
        }
    }

    // L'app se ferme : plus de relais ni de notification
    @Override
    protected void handleOnDestroy() {
        mairieOuverte = false;
        arreterSms();
        toutArreter();
        mairie.fermer();
    }

    // Les autorisations demandées dépendent de la version d'Android
    private String[] aliasNecessaires() {
        List<String> liste = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) liste.add("bluetooth");
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) liste.add("wifi");
        if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.S_V2) liste.add("position");
        return liste.toArray(new String[0]);
    }

    private boolean toutAccorde() {
        for (String alias : aliasNecessaires()) {
            if (getPermissionState(alias) != PermissionState.GRANTED) return false;
        }
        return true;
    }

    @PluginMethod
    public void demarrer(PluginCall call) {
        nom = call.getString("nom", "vigipop");
        if (toutAccorde()) lancer(call);
        else requestPermissionForAliases(aliasNecessaires(), call, "apresAutorisations");
    }

    @PermissionCallback
    private void apresAutorisations(PluginCall call) {
        if (toutAccorde()) lancer(call);
        else call.reject("Autorisations refusées : Bluetooth et appareils à proximité sont nécessaires pour le relais.");
    }

    private void lancer(PluginCall call) {
        if (actif) {
            call.resolve();
            return;
        }
        actif = true;
        AdvertisingOptions annonce = new AdvertisingOptions.Builder().setStrategy(Strategy.P2P_CLUSTER).build();
        DiscoveryOptions recherche = new DiscoveryOptions.Builder().setStrategy(Strategy.P2P_CLUSTER).build();
        client.startAdvertising(nom, SERVICE_ID, cycle, annonce)
            .addOnSuccessListener(v -> journal("Annonce démarrée"))
            .addOnFailureListener(e -> journal("Annonce impossible : " + e.getMessage()));
        client.startDiscovery(SERVICE_ID, decouverte, recherche)
            .addOnSuccessListener(v -> journal("Recherche démarrée"))
            .addOnFailureListener(e -> journal("Recherche impossible : " + e.getMessage()));
        reglerService();
        call.resolve();
    }

    @PluginMethod
    public void arreter(PluginCall call) {
        toutArreter();
        call.resolve();
    }

    private void toutArreter() {
        actif = false;
        fil.removeCallbacksAndMessages(null);
        client.stopAdvertising();
        client.stopDiscovery();
        client.stopAllEndpoints();
        connectes.clear();
        enCours.clear();
        reglerService();
    }

    /** Envoie une chaîne à un voisin (vers) ou à tous les voisins connectés, sauf un (sauf). */
    @PluginMethod
    public void envoyer(PluginCall call) {
        String donnees = call.getString("donnees", "");
        String vers = call.getString("vers");
        String sauf = call.getString("sauf");
        List<String> cibles = new ArrayList<>();
        if (vers != null) {
            if (connectes.containsKey(vers)) cibles.add(vers);
        } else {
            for (String id : connectes.keySet()) if (!id.equals(sauf)) cibles.add(id);
        }
        if (!cibles.isEmpty()) {
            client.sendPayload(cibles, Payload.fromBytes(donnees.getBytes(StandardCharsets.UTF_8)))
                .addOnFailureListener(e -> journal("Envoi impossible : " + e.getMessage()));
        }
        JSObject r = new JSObject();
        r.put("envoyes", cibles.size());
        call.resolve(r);
    }

    /** Téléphone d'un agent : se rend visible de l'ordinateur de la mairie (Chrome ou Edge, page « Sans réseau »). */
    @PluginMethod
    public void ouvrirMairie(PluginCall call) {
        List<String> manquantes = new ArrayList<>();
        if (!toutAccorde()) manquantes.addAll(java.util.Arrays.asList(aliasNecessaires()));
        if (passerelle() && getPermissionState("sms") != PermissionState.GRANTED) manquantes.add("sms");
        if (manquantes.isEmpty()) ouvrirLien(call);
        else requestPermissionForAliases(manquantes.toArray(new String[0]), call, "apresAutorisationsMairie");
    }

    // Résultat : passerelle (version capable de lire les SMS), sms (lecture réellement autorisée)
    private void ouvrirLien(PluginCall call) {
        String erreur = mairie.ouvrir();
        if (erreur == null) {
            accepterPartage(true);
            mairieOuverte = true;
            reglerService();
            JSObject r = new JSObject();
            r.put("passerelle", passerelle());
            r.put("sms", ecouterSms());
            call.resolve(r);
        } else call.reject(erreur);
    }

    @PermissionCallback
    private void apresAutorisationsMairie(PluginCall call) {
        // SMS refusés : la liaison Bluetooth s'ouvre quand même, l'écran le signale
        if (toutAccorde()) ouvrirLien(call);
        else call.reject("Autorisations refusées : Bluetooth et appareils à proximité sont nécessaires.");
    }

    @PluginMethod
    public void fermerMairie(PluginCall call) {
        accepterPartage(false);
        mairieOuverte = false;
        arreterSms();
        mairie.fermer();
        reglerService();
        call.resolve();
    }

    @PluginMethod
    public void envoyerMairie(PluginCall call) {
        mairie.envoyer(call.getString("donnees", ""));
        call.resolve();
    }

    private final EndpointDiscoveryCallback decouverte = new EndpointDiscoveryCallback() {
        @Override
        public void onEndpointFound(@NonNull String id, @NonNull DiscoveredEndpointInfo info) {
            String autre = info.getEndpointName();
            noms.put(id, autre);
            evenement("trouve", id, autre, null);
            // Un seul des deux demande la connexion (évite les collisions) ; l'autre prend le relais s'il ne se passe rien
            long delai = nom.compareTo(autre) < 0 ? 0 : DELAI_SECOURS_MS;
            fil.postDelayed(() -> demanderConnexion(id), delai);
        }

        @Override
        public void onEndpointLost(@NonNull String id) {
            evenement("hors-portee", id, noms.get(id), null);
        }
    };

    private void demanderConnexion(String id) {
        if (!actif || connectes.containsKey(id) || enCours.contains(id)) return;
        enCours.add(id);
        client.requestConnection(nom, id, cycle).addOnFailureListener(e -> {
            enCours.remove(id);
            journal("Demande de connexion à " + noms.get(id) + " : " + e.getMessage());
        });
    }

    private final ConnectionLifecycleCallback cycle = new ConnectionLifecycleCallback() {
        @Override
        public void onConnectionInitiated(@NonNull String id, @NonNull ConnectionInfo info) {
            enCours.add(id);
            noms.put(id, info.getEndpointName());
            // Acceptation automatique : les paquets sont chiffrés ou signés, la connexion seule ne donne accès à rien
            client.acceptConnection(id, reception);
        }

        @Override
        public void onConnectionResult(@NonNull String id, @NonNull ConnectionResolution resultat) {
            enCours.remove(id);
            if (resultat.getStatus().isSuccess()) {
                connectes.put(id, noms.get(id));
                evenement("connecte", id, noms.get(id), null);
            } else {
                evenement("echec", id, noms.get(id), "code " + resultat.getStatus().getStatusCode());
            }
        }

        @Override
        public void onDisconnected(@NonNull String id) {
            connectes.remove(id);
            evenement("deconnecte", id, noms.get(id), null);
        }
    };

    private final PayloadCallback reception = new PayloadCallback() {
        @Override
        public void onPayloadReceived(@NonNull String id, @NonNull Payload payload) {
            if (payload.getType() != Payload.Type.BYTES || payload.asBytes() == null) return;
            JSObject m = new JSObject();
            m.put("de", id);
            m.put("nom", noms.get(id));
            m.put("donnees", new String(payload.asBytes(), StandardCharsets.UTF_8));
            notifyListeners("message", m);
        }

        @Override
        public void onPayloadTransferUpdate(@NonNull String id, @NonNull PayloadTransferUpdate maj) {}
    };

    private void evenement(String type, String id, String autre, String detail) {
        JSObject e = new JSObject();
        e.put("type", type);
        e.put("id", id);
        e.put("nom", autre);
        if (detail != null) e.put("detail", detail);
        notifyListeners("voisin", e);
    }

    private void journal(String texte) {
        JSObject e = new JSObject();
        e.put("texte", texte);
        notifyListeners("journal", e);
    }
}
