package fr.vigipop.app;

import android.Manifest;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.view.WindowManager;

import androidx.annotation.NonNull;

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
 * Essai de relais entre téléphones proches (Bluetooth et Wi-Fi, sans Internet), par Google Nearby Connections.
 *
 * Ce plugin ne fait que TRANSPORTER des paquets (chaînes de texte) vers les téléphones vigiPop à portée.
 * Toute la logique (paquets, relais de proche en proche, mesures) reste dans l'app web : src/outils/relaisProche.ts.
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
        })
    }
)
public class RelaisProchePlugin extends Plugin {

    private static final String SERVICE_ID = "fr.vigipop.relais";
    // Celui des deux téléphones dont le nom est le plus grand attend ce délai avant de demander lui-même la connexion
    private static final long DELAI_SECOURS_MS = 8000;

    private ConnectionsClient client;
    private String nom = "";
    private boolean actif = false;
    private final Map<String, String> connectes = new HashMap<>();
    private final Map<String, String> noms = new HashMap<>();
    private final Set<String> enCours = new HashSet<>();
    private final Handler fil = new Handler(Looper.getMainLooper());

    @Override
    public void load() {
        client = Nearby.getConnectionsClient(getContext());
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
        else call.reject("Autorisations refusées : Bluetooth et appareils à proximité sont nécessaires pour l'essai.");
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
        // Pendant l'essai, l'écran reste allumé (l'app au premier plan)
        getActivity().runOnUiThread(() -> getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON));
        call.resolve();
    }

    @PluginMethod
    public void arreter(PluginCall call) {
        actif = false;
        fil.removeCallbacksAndMessages(null);
        client.stopAdvertising();
        client.stopDiscovery();
        client.stopAllEndpoints();
        connectes.clear();
        enCours.clear();
        getActivity().runOnUiThread(() -> getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON));
        call.resolve();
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

    @PluginMethod
    public void batterie(PluginCall call) {
        BatteryManager bm = (BatteryManager) getContext().getSystemService(android.content.Context.BATTERY_SERVICE);
        JSObject r = new JSObject();
        r.put("niveau", bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY));
        r.put("enCharge", bm.isCharging());
        r.put("appareil", Build.MANUFACTURER + " " + Build.MODEL + " (Android " + Build.VERSION.RELEASE + ")");
        call.resolve(r);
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
            // Essai : acceptation automatique. La vraie app chiffrera les paquets, la connexion seule ne donne accès à rien.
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
