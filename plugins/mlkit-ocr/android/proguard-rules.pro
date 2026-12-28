# ProGuard rules for mlkit-ocr plugin
# Keep Capacitor plugin base classes
-keep class com.getcapacitor.** { *; }
-keep interface com.getcapacitor.** { *; }

# Keep ML Kit text recognition classes
-keep class com.google.mlkit.** { *; }
-keep interface com.google.mlkit.** { *; }

# Keep ZhKas mlkitocr plugin
-keep class com.zhkas.mlkitocr.** { *; }
-keepnames class com.zhkas.mlkitocr.** { *; }
