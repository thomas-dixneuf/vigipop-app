package fr.vigipop.app;

import android.annotation.SuppressLint;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothGatt;
import android.bluetooth.BluetoothGattCharacteristic;
import android.bluetooth.BluetoothGattDescriptor;
import android.bluetooth.BluetoothGattServer;
import android.bluetooth.BluetoothGattServerCallback;
import android.bluetooth.BluetoothGattService;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothProfile;
import android.bluetooth.le.AdvertiseCallback;
import android.bluetooth.le.AdvertiseData;
import android.bluetooth.le.AdvertiseSettings;
import android.bluetooth.le.BluetoothLeAdvertiser;
import android.content.Context;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelUuid;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.Arrays;
import java.util.UUID;

/**
 * Lien Bluetooth basse consommation avec l'ordinateur de la mairie (Web Bluetooth, src/mairie/lienTelephone.ts).
 * L'ordinateur se connecte au téléphone, jamais l'inverse. Un texte est découpé en morceaux : 1 octet (1 = dernier
 * morceau, 0 = à suivre) puis le contenu. Les textes sont des paquets déjà chiffrés ou signés.
 */
@SuppressLint("MissingPermission") // Autorisations vérifiées par RelaisProchePlugin avant ouvrir()
class LienMairie {

    interface Ecoute {
        void surLien(boolean relie);

        void surTexte(String texte);
    }

    // Mêmes identifiants dans src/mairie/lienTelephone.ts
    private static final UUID SERVICE = UUID.fromString("7f1b0001-5c1e-4c39-9d0b-76696769506f");
    private static final UUID SORTIE = UUID.fromString("7f1b0002-5c1e-4c39-9d0b-76696769506f");
    private static final UUID ENTREE = UUID.fromString("7f1b0003-5c1e-4c39-9d0b-76696769506f");
    private static final UUID TAILLE = UUID.fromString("7f1b0004-5c1e-4c39-9d0b-76696769506f");
    private static final UUID ABONNEMENT = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb");
    private static final int TEXTE_MAX = 64 * 1024;

    private final Context contexte;
    private final Ecoute ecoute;
    // Tout passe par ce fil : les réponses Bluetooth arrivent sur d'autres
    private final Handler fil = new Handler(Looper.getMainLooper());

    private volatile BluetoothGattServer serveur;
    private volatile BluetoothLeAdvertiser annonceur;
    private BluetoothGattCharacteristic sortie;
    private BluetoothDevice ordinateur;
    private volatile int mtu = 23;
    private final ArrayDeque<byte[]> aEnvoyer = new ArrayDeque<>();
    private boolean envoiEnCours = false;
    private final ByteArrayOutputStream recu = new ByteArrayOutputStream();

    LienMairie(Context contexte, Ecoute ecoute) {
        this.contexte = contexte;
        this.ecoute = ecoute;
    }

    /** null si tout va bien, sinon la raison à afficher. */
    String ouvrir() {
        if (serveur != null) return null;
        BluetoothManager gestion = (BluetoothManager) contexte.getSystemService(Context.BLUETOOTH_SERVICE);
        BluetoothAdapter bluetooth = gestion == null ? null : gestion.getAdapter();
        if (bluetooth == null || !bluetooth.isEnabled()) return "Le Bluetooth du téléphone est éteint.";
        annonceur = bluetooth.getBluetoothLeAdvertiser();
        if (annonceur == null) return "Ce téléphone ne peut pas se relier à un ordinateur de cette façon.";
        serveur = gestion.openGattServer(contexte, reponses);
        if (serveur == null) return "Le Bluetooth ne répond pas. Éteignez-le puis rallumez-le.";

        BluetoothGattService service = new BluetoothGattService(SERVICE, BluetoothGattService.SERVICE_TYPE_PRIMARY);
        sortie = new BluetoothGattCharacteristic(SORTIE, BluetoothGattCharacteristic.PROPERTY_NOTIFY, 0);
        sortie.addDescriptor(new BluetoothGattDescriptor(ABONNEMENT, BluetoothGattDescriptor.PERMISSION_READ | BluetoothGattDescriptor.PERMISSION_WRITE));
        service.addCharacteristic(sortie);
        service.addCharacteristic(new BluetoothGattCharacteristic(ENTREE, BluetoothGattCharacteristic.PROPERTY_WRITE, BluetoothGattCharacteristic.PERMISSION_WRITE));
        service.addCharacteristic(new BluetoothGattCharacteristic(TAILLE, BluetoothGattCharacteristic.PROPERTY_READ, BluetoothGattCharacteristic.PERMISSION_READ));
        serveur.addService(service);
        return null;
    }

    void fermer() {
        if (annonceur != null) {
            try {
                annonceur.stopAdvertising(annonce);
            } catch (RuntimeException e) {
                // Bluetooth éteint entre-temps
            }
        }
        if (serveur != null) serveur.close();
        annonceur = null;
        serveur = null;
        delier();
    }

    void envoyer(String texte) {
        fil.post(() -> {
            if (ordinateur == null) return;
            byte[] octets = texte.getBytes(StandardCharsets.UTF_8);
            int taille = morceau() - 1;
            for (int i = 0; i < octets.length; i += taille) {
                int fin = Math.min(i + taille, octets.length);
                byte[] m = new byte[fin - i + 1];
                m[0] = (byte) (fin == octets.length ? 1 : 0);
                System.arraycopy(octets, i, m, 1, fin - i);
                aEnvoyer.add(m);
            }
            suivant();
        });
    }

    // Taille utile d'un échange Bluetooth
    private int morceau() {
        return Math.max(20, Math.min(mtu - 3, 500));
    }

    private void suivant() {
        if (envoiEnCours || ordinateur == null || serveur == null || aEnvoyer.isEmpty()) return;
        byte[] m = aEnvoyer.poll();
        envoiEnCours = true;
        boolean parti;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            parti = serveur.notifyCharacteristicChanged(ordinateur, sortie, false, m) == 0;
        } else {
            sortie.setValue(m);
            parti = serveur.notifyCharacteristicChanged(ordinateur, sortie, false);
        }
        if (!parti) {
            // Occupé : même morceau dans un instant, pour ne pas abîmer le texte
            aEnvoyer.addFirst(m);
            envoiEnCours = false;
            fil.postDelayed(this::suivant, 200);
        }
    }

    // Une réponse peut arriver juste après la fermeture du lien
    private void repondre(BluetoothDevice appareil, int demande, int statut, int debut, byte[] valeur) {
        BluetoothGattServer s = serveur;
        if (s != null) s.sendResponse(appareil, demande, statut, debut, valeur);
    }

    private void delier() {
        fil.post(() -> {
            boolean etaitRelie = ordinateur != null;
            ordinateur = null;
            envoiEnCours = false;
            aEnvoyer.clear();
            recu.reset();
            mtu = 23;
            if (etaitRelie) ecoute.surLien(false);
        });
    }

    private final AdvertiseCallback annonce = new AdvertiseCallback() {};

    private final BluetoothGattServerCallback reponses = new BluetoothGattServerCallback() {
        @Override
        public void onServiceAdded(int statut, BluetoothGattService service) {
            BluetoothLeAdvertiser a = annonceur;
            if (a == null) return;
            AdvertiseSettings reglages = new AdvertiseSettings.Builder()
                .setAdvertiseMode(AdvertiseSettings.ADVERTISE_MODE_LOW_LATENCY)
                .setConnectable(true)
                .build();
            AdvertiseData donnees = new AdvertiseData.Builder().addServiceUuid(new ParcelUuid(SERVICE)).build();
            // Le nom du téléphone, pour que l'agent le reconnaisse dans la liste de l'ordinateur
            AdvertiseData nom = new AdvertiseData.Builder().setIncludeDeviceName(true).build();
            a.startAdvertising(reglages, donnees, nom, annonce);
        }

        @Override
        public void onConnectionStateChange(BluetoothDevice appareil, int statut, int etat) {
            if (etat == BluetoothProfile.STATE_DISCONNECTED) {
                fil.post(() -> {
                    if (appareil.equals(ordinateur)) delier();
                });
            }
        }

        @Override
        public void onMtuChanged(BluetoothDevice appareil, int taille) {
            mtu = taille;
        }

        @Override
        public void onCharacteristicReadRequest(BluetoothDevice appareil, int demande, int debut, BluetoothGattCharacteristic c) {
            byte[] valeur = String.valueOf(morceau()).getBytes(StandardCharsets.UTF_8);
            byte[] reste = debut >= valeur.length ? new byte[0] : Arrays.copyOfRange(valeur, debut, valeur.length);
            repondre(appareil, demande, BluetoothGatt.GATT_SUCCESS, debut, reste);
        }

        @Override
        public void onDescriptorReadRequest(BluetoothDevice appareil, int demande, int debut, BluetoothGattDescriptor d) {
            byte[] valeur = appareil.equals(ordinateur)
                ? BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE
                : BluetoothGattDescriptor.DISABLE_NOTIFICATION_VALUE;
            repondre(appareil, demande, BluetoothGatt.GATT_SUCCESS, debut, valeur);
        }

        // L'ordinateur s'abonne : le lien est prêt
        @Override
        public void onDescriptorWriteRequest(BluetoothDevice appareil, int demande, BluetoothGattDescriptor d, boolean prepare, boolean reponse, int debut, byte[] valeur) {
            if (reponse) repondre(appareil, demande, BluetoothGatt.GATT_SUCCESS, debut, valeur);
            boolean abonne = Arrays.equals(valeur, BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE);
            fil.post(() -> {
                if (!abonne) return;
                ordinateur = appareil;
                envoiEnCours = false;
                aEnvoyer.clear();
                recu.reset();
                ecoute.surLien(true);
            });
        }

        @Override
        public void onCharacteristicWriteRequest(BluetoothDevice appareil, int demande, BluetoothGattCharacteristic c, boolean prepare, boolean reponse, int debut, byte[] valeur) {
            boolean accepte = !prepare && valeur != null && valeur.length > 0 && ENTREE.equals(c.getUuid());
            if (reponse) {
                repondre(appareil, demande, accepte ? BluetoothGatt.GATT_SUCCESS : BluetoothGatt.GATT_REQUEST_NOT_SUPPORTED, debut, null);
            }
            if (!accepte) return;
            byte[] m = valeur.clone();
            fil.post(() -> {
                if (!appareil.equals(ordinateur)) return;
                if (recu.size() + m.length > TEXTE_MAX) recu.reset();
                recu.write(m, 1, m.length - 1);
                if (m[0] == 1) {
                    String texte = new String(recu.toByteArray(), StandardCharsets.UTF_8);
                    recu.reset();
                    ecoute.surTexte(texte);
                }
            });
        }

        @Override
        public void onNotificationSent(BluetoothDevice appareil, int statut) {
            fil.post(() -> {
                envoiEnCours = false;
                suivant();
            });
        }
    };
}
