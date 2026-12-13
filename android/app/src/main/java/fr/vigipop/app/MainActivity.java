package fr.vigipop.app;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Essai de relais entre téléphones (transport seulement, la logique reste dans l'app web)
        registerPlugin(RelaisProchePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
