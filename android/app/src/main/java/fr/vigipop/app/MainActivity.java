package fr.vigipop.app;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Relais entre téléphones (transport seulement, la logique reste dans l'app web)
        registerPlugin(RelaisProchePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
