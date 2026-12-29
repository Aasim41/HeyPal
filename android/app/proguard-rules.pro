# Production ProGuard / R8 keep rules for HeyPal (ready when minifyEnabled is turned on)

# Keep Capacitor bridge, plugins, and WebView JS annotations
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod,SourceFile,LineNumberTable
-keep class com.getcapacitor.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class * extends com.getcapacitor.Plugin {
    @com.getcapacitor.PluginMethod public void *(com.getcapacitor.PluginCall);
}

# Keep HeyPal native activities, receivers, widgets, and services
-keep class com.lumina.smartexpense.** { *; }

# Keep Google ML Kit OCR & Barcode scanner models
-keep class com.google.mlkit.** { *; }
-keep class com.google.android.gms.** { *; }

# Keep AndroidX Biometric, CameraX, and WorkManager
-keep class androidx.biometric.** { *; }
-keep class androidx.camera.** { *; }
-keep class androidx.work.** { *; }

# Keep org.json safely
-dontwarn org.json.**
