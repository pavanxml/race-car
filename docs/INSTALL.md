# Install APEX Formula

Download installers from [GitHub Releases](https://github.com/pavanxml/race-car/releases). You do not need Node.js, Java, Android Studio, or a local server to play.

## Windows

Use `APEX-Formula-VERSION-Windows-x64-Setup.exe` on 64-bit Windows 10 or Windows 11. Run it, choose the installation folder, and launch **APEX Formula** from the Start menu or desktop shortcut. The installer includes the game engine and all game assets. Administrator access is not required for the default per-user installation.

This initial Windows installer is not Authenticode-signed, so Windows may display an unknown-publisher warning. Only use the release from this repository and compare its SHA-256 checksum with `SHA256SUMS.txt`. Future releases can use a publisher certificate without changing the game.

Keyboard: W/Up accelerates; S/Down brakes and then reverses; A/D or Left/Right steers; Shift activates ERS; C changes camera; P requests a pit stop; Escape pauses. F11 toggles the desktop window's fullscreen mode. Uninstall through Windows Settings → Apps → Installed apps. Updates preserve the device profile; uninstalling retains it by default.

## Android

Use `APEX-Formula-VERSION-Android.apk` on Android 8.0 or newer, with a current Android System WebView and a GPU that supports WebGL 2 / OpenGL ES 3.0. Download the APK on the phone, open it, and permit installation from that download source if Android asks. Install and launch **APEX Formula**. The APK is signed with the project's release key, not a debug key. It supports Android ARM and x86 devices because the game does not include architecture-specific native libraries.

The app opens in landscape. Hold GAS to accelerate and BRAKE to slow down or reverse. Use the steering buttons, or enable tilt and recenter with the phone held comfortably. Start with Auto graphics; use Performance on slower phones. Backgrounding the app stops local simulation and releases driving inputs. Reinstalling a newer APK signed with the same release key preserves progress. Android uninstall or Clear storage removes local progress.

## Offline and online play

Grand Prix, time attack, championship, garage upgrades, driver name, settings and lap history work offline. Each installation has its own saved profile. It does not import or synchronize a ChatGPT website account.

Online rooms require internet and use the same hosted racing service as the website. Share the six-character room code with friends. Windows, Android and website players can share a room. A slow or interrupted connection can still affect other drivers' motion; offline races remain available.

The browser version remains at [Play APEX Formula](https://apex-racing-unleashed-nov7.rakesh637413.chatgpt.site/).

## Verify a download

In PowerShell: `Get-FileHash .\APEX-Formula-VERSION-Windows-x64-Setup.exe -Algorithm SHA256`.

In WSL/Linux, place the files beside `SHA256SUMS.txt`, then run `sha256sum -c SHA256SUMS.txt`.
