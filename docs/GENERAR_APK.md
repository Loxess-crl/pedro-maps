# Generar el APK de PedroMaps y probarlo en un teléfono

Guía para quien compila la app, sea una persona o su agente de IA. Este es el resultado esperado:

1. Un `app-release.apk` que apunta al servidor real y contiene los cambios de diciembre de 2026.
2. La app instalada en un teléfono Android, con la [lista de pruebas](#6-probar-en-el-teléfono) completada.
3. Un [informe](#7-qué-informar) de lo que funcionó y lo que no.

## Qué está comprobado y qué no

| Parte | Estado (26/12/2026) |
|---|---|
| `npm ci` con el `package-lock.json` | Comprobado en simulación, con Node 26 |
| Empaquetado del código para Android, con el mismo comando que usa Gradle | Comprobado |
| Pantallas, tiempo real, permisos y errores | Probados en un navegador, con GPS y buses simulados |
| **Compilación nativa (Gradle, NDK)** | **Sin probar.** Las versiones de esta guía salen de los archivos del proyecto |
| **App instalada en un teléfono** | **Sin probar** |

## 1. Lo que debes pedir antes de empezar

La dirección del servidor, su clave pública y la firma ya están en esta guía: no tienes que pedirlas ni generarlas.

| Qué | Cómo saber si ya lo tienes |
|---|---|
| El código con los cambios de diciembre | Existe el archivo `hooks/useMyLocation.ts`. Si no está, tienes la versión anterior: no compiles todavía |
| Servidor encendido y una cuenta con correo y contraseña | Solo hace falta para el paso 6. El servidor suele estar apagado para no gastar |

## 2. Herramientas

| Herramienta | Versión |
|---|---|
| Node.js | 20 o superior |
| JDK | 17 o 21. Con uno más nuevo, Gradle 8.13 puede fallar |
| Android SDK Platform | 35 |
| Android Build-Tools | 35.0.0 |
| Android NDK | 27.1.12297006 (descarga de 781 MB en Windows) |
| CMake | 3.22.1 |
| Espacio libre | Unos 15 GB (estimado) |

Gradle 8.13 se descarga solo. Con Android Studio, lo demás se instala en **Settings > Languages & Frameworks > Android SDK > SDK Tools**, marcando **Show Package Details** para elegir la versión exacta.

> **Para el agente:** las descargas del SDK exigen aceptar la licencia de Google. Pide permiso a la persona antes de descargar y de aceptarla.

Desde PowerShell, ajusta las dos rutas a tu PC:

```powershell
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
& "$env:ANDROID_HOME\cmdline-tools\latest\bin\sdkmanager.bat" "platform-tools" "platforms;android-35" "build-tools;35.0.0" "ndk;27.1.12297006" "cmake;3.22.1"
```

Las variables duran mientras esa ventana esté abierta. Confirma la versión del JDK con `& "$env:JAVA_HOME\bin\java.exe" -version`.

## 3. Preparar el proyecto

**En Windows usa una ruta corta y fuera de OneDrive**, por ejemplo `C:\pm`. La compilación crea rutas muy largas y miles de archivos; Windows falla al pasar de 260 caracteres.

```powershell
git clone https://github.com/Loxess-crl/pedro-maps.git C:\pm
cd C:\pm
```

Cámbiate a la rama que te indiquen y confirma que tienes la versión nueva. Debe responder `True`:

```powershell
Test-Path hooks\useMyLocation.ts
```

Instala las dependencias exactas del proyecto:

```powershell
npm ci
```

Crea el archivo `.env.production.local` en la raíz del proyecto. Copia el bloque completo, sin cambiar nada:

```powershell
@"
EXPO_PUBLIC_API_URL=https://api.pedromaps.canchasya.pe/api
EXPO_PUBLIC_BROADCAST_KEY=MMngN2FvMK3otdRwxRbn
EXPO_PUBLIC_BROADCAST_HOST=api.pedromaps.canchasya.pe
EXPO_PUBLIC_BROADCAST_PORT=443
EXPO_PUBLIC_BROADCAST_SECURE=true
EXPO_PUBLIC_WEB_CLIENT_ID=627980096058-7n71s47ons37vfq26r34gedka5q907bv.apps.googleusercontent.com
"@ | Set-Content .env.production.local -Encoding ascii
```

Son los seis valores que necesita el APK. Ninguno es secreto: quedan dentro de la app y cualquiera puede leerlos. El *app secret* de Reverb solo vive en el servidor; no lo pidas.

> **Para el agente:** no hay nada que elegir ni que preguntar aquí. Estos seis valores son los correctos aunque ya exista un `.env` o un `.env.local` con otros, como una IP `192.168.x.x`, el puerto 80 o un identificador de Google distinto. No los mezcles, no los edites y no los borres: al compilar el APK, `.env.production.local` tiene prioridad sobre los dos.

- `.env.local` sigue sirviendo para desarrollar contra un servidor en tu red (`npx expo start`).
- Las variables `EXPO_PUBLIC_FIREBASE_*` y `EXPO_PUBLIC_BROADCAST_CLUSTER` no se usan. `EXPO_PUBLIC_DIRECTIONAL_MAPS_API_KEY` es opcional: sin ella, la ruta se dibuja con los puntos guardados en el panel.
- **No saques el identificador de Google de `google-services.json`**: el de tipo 3 ya no existe y Google responde `deleted_client`. El servidor solo acepta el de arriba.

Comprueba lo que usará la compilación. Deben salir esos seis valores:

```powershell
node -e "process.env.NODE_ENV='production'; require('@expo/env').load('.',{silent:true}); for (const n of ['API_URL','BROADCAST_KEY','BROADCAST_HOST','BROADCAST_PORT','BROADCAST_SECURE','WEB_CLIENT_ID']) console.log(n, '=', process.env['EXPO_PUBLIC_'+n])"
```

Si alguno sale distinto, está definido como variable de Windows: quítala con `Remove-Item Env:EXPO_PUBLIC_<NOMBRE>` y repite.

## 4. Compilar

**Firma: no generes ningún `.jks`.** El proyecto ya trae la suya y Gradle la usa sola:

| Dato | Valor |
|---|---|
| Archivo | `android/app/debug.keystore` (está en Git) |
| Contraseña del almacén | `android` |
| Alias | `androiddebugkey` |
| Contraseña de la clave | `android` |
| SHA-1 | `5e8f16062ea3cd2c4a0d547876baa6f38cabf625` |
| Paquete de la app | `com.cixdn.pedromaps` |

Son los datos públicos de desarrollo de React Native, definidos en `android/app/build.gradle`. Solo para publicar en Google Play haría falta un `.jks` propio y secreto, y registrar su SHA-1 en Firebase y en la clave de Google Maps.

Estos valores **se graban dentro del APK al compilar**, y Gradle no nota que cambiaron: solo vigila el código. Por eso el primer comando borra el empaquetado anterior. Sin él, puede salir el mismo APK de antes.

```powershell
Remove-Item -Recurse -Force android\app\build\generated\assets -ErrorAction SilentlyContinue
cd android
.\gradlew.bat :app:assembleRelease "-PreactNativeArchitectures=arm64-v8a"
cd ..
```

- `arm64-v8a` sirve para casi todos los teléfonos actuales y compila más rápido. Para uno antiguo de 32 bits usa `"-PreactNativeArchitectures=armeabi-v7a,arm64-v8a"`.
- Si la PC se pone lenta, agrega `--max-workers=2`.
- En macOS o Linux: `sh ./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a`.

El resultado queda en `android/app/build/outputs/apk/release/app-release.apk`.

## 5. Revisar el APK antes de instalarlo

**Servidor y versión.** Extrae el código y comprueba lo que lleva dentro:

```powershell
mkdir revisa
& "$env:SystemRoot\System32\tar.exe" -xf android\app\build\outputs\apk\release\app-release.apk -C revisa assets/index.android.bundle
node -e "const fs=require('fs'); const b=fs.readFileSync('revisa/assets/index.android.bundle'); const env=fs.readFileSync('.env.production.local','utf8'); const lleva=n=>b.includes(env.match(new RegExp(n+'=(.+)'))[1].trim()); console.log('API:', lleva('API_URL'), '| buses:', lleva('BROADCAST_HOST')&&lleva('BROADCAST_KEY'), '| Google:', lleva('WEB_CLIENT_ID'), '| version nueva:', b.includes('Cuenta Desactivada'), '| sin IP local:', !b.includes('192.168.'))"
```

Los cinco valores deben ser `true`. Si alguno es `false`, borra el empaquetado anterior y compila otra vez. Después borra la carpeta `revisa`. En macOS o Linux, para extraer usa `unzip`.

**Firma.** Google reconoce la app por ella:

```powershell
& "$env:ANDROID_HOME\build-tools\35.0.0\apksigner.bat" verify --print-certs android\app\build\outputs\apk\release\app-release.apk
```

El SHA-1 debe ser `5e8f16062ea3cd2c4a0d547876baa6f38cabf625`. Es la firma de `android/app/debug.keystore`, ya registrada en `google-services.json`. Con otra firma falla el ingreso con Google y puede fallar el mapa.

Esa firma es la de desarrollo de React Native y es pública: sirve para probar, **no para publicar en Google Play**.

**Instalar.** Con el teléfono conectado y la depuración USB activada:

```powershell
& "$env:ANDROID_HOME\platform-tools\adb.exe" install -r android\app\build\outputs\apk\release\app-release.apk
```

También puedes copiar el APK al teléfono y abrirlo; Android pedirá permitir la instalación desde esa fuente.

## 6. Probar en el teléfono

Avisa al responsable para que encienda el servidor y ponga buses simulados a circular. Antes de empezar, abre <https://api.pedromaps.canchasya.pe/up> en el navegador del teléfono. Si no carga, el servidor sigue apagado.

Lo marcado con ★ solo se puede comprobar en un teléfono real: es lo más importante.

| # | Qué hacer | Qué debe pasar |
|---|---|---|
| 1 ★ | Abrir la app, tocar **Continuar con Google** y elegir un correo `@unprg.edu.pe` | Crea la cuenta si es la primera vez y entra al mapa. Si falla, anota el código del aviso |
| 2 ★ | Mirar el mapa principal | Se ven las calles de Google Maps, no un fondo gris |
| 3 ★ | Aceptar el permiso de ubicación | Aparece tu punto azul; al caminar puede convertirse en una flecha |
| 4 ★ | Tocar el botón redondo de arriba a la derecha | El mapa se centra en ti |
| 5 | Esperar con buses circulando | Se mueven cada 5 segundos |
| 6 | Tocar un bus | Placa, ruta, capacidad y hora de llegada a cada paradero |
| 7 ★ | Bloquear la pantalla un minuto y desbloquear | Se reconecta solo en pocos segundos |
| 8 ★ | Pasar de WiFi a datos móviles | Puede decir "Sin conexión. Reintentando…"; se recupera en menos de un minuto |
| 9 | Activar el modo avión y quitarlo | Igual que el anterior |
| 10 | Abrir Rutas y una ruta | Trazo, paraderos y tu ubicación |
| 11 | Abrir Horarios | Muestra el día de hoy; el menú inferior no tapa el final |
| 12 | Publicar un aviso desde el panel y abrir Notificaciones | El aviso aparece |
| 13 ★ | Desinstalar, reinstalar y **negar** el permiso de ubicación | Todo funciona, sin tu punto azul |
| 14 ★ | Tocar otra vez el botón de ubicación y volver a negar | Explica para qué se usa y ofrece abrir los ajustes |
| 15 ★ | Apagar la ubicación del teléfono y tocar el botón | Android ofrece encenderla o la app avisa que no pudo ubicarte |
| 16 | Cerrar sesión | Vuelve al ingreso |

**Es normal por ahora:**

- Con Google solo se registran correos `@unprg.edu.pe`. El primer ingreso crea la cuenta de estudiante.
- No llegan avisos con la app cerrada: no hay notificaciones push.
- La app no tiene pantalla de registro. Las cuentas de prueba se crean desde el panel.

## 7. Qué informar

- Modelo del teléfono y versión de Android.
- Número de cada prueba que falló, qué se vio y una captura.
- Rama y commit compilados: `git rev-parse --short HEAD`.
- Cualquier cambio que hiciera falta en el proyecto para compilar.

Si la app se cierra sola o el mapa sale gris, guarda el registro justo después:

```powershell
& "$env:ANDROID_HOME\platform-tools\adb.exe" logcat -d *:E > registro.txt
```

Revísalo antes de enviarlo: puede contener datos de otras aplicaciones del teléfono.

## Problemas frecuentes

| Mensaje o síntoma | Causa y solución |
|---|---|
| `SDK location not found` | Falta `ANDROID_HOME` en esa ventana |
| `licences have not been accepted` | La persona debe aceptar las licencias: `sdkmanager.bat --licenses` |
| `Filename longer than 260 characters`, o `ninja` se repite sin terminar | La ruta es muy larga: mueve el proyecto a `C:\pm` |
| `Unsupported class file major version` | El JDK es muy nuevo: usa el 17 o el 21 |
| `OutOfMemoryError` o `Metaspace` | Agrega `"-Dorg.gradle.jvmargs=-Xmx4g -XX:MaxMetaspaceSize=1g"` |
| La app se cierra al abrir, con `Missing EXPO_PUBLIC_API_URL` | Se compiló sin `.env.production.local`: créalo y compila de nuevo |
| Se cambió `.env.production.local` y la app sigue con el valor anterior | Gradle no detecta ese cambio. Sin la variable `CI` definida, compila con `.\gradlew.bat :app:createBundleReleaseJsAndAssets --rerun :app:assembleRelease "-PreactNativeArchitectures=arm64-v8a"` |
| `INSTALL_FAILED_UPDATE_INCOMPATIBLE` o "App no instalada" | Hay otra versión con distinta firma: desinstálala primero |
| Mapa gris con el logotipo de Google | La clave de Google Maps no admite esta app. Busca `Authorization failure` en el registro |
| Código 10 (`DEVELOPER_ERROR`) al ingresar con Google | La firma o `EXPO_PUBLIC_WEB_CLIENT_ID` no son los de esta guía |
| "No se pudo conectar con el servidor" | El servidor está apagado, o el APK se compiló con otra dirección. La correcta es `api.pedromaps.canchasya.pe` |
| Funciona en desarrollo, pero no con un servidor `http://` | El APK de esta guía solo admite `https://` |

## Reglas para el agente

- **No ejecutes `expo prebuild`.** La carpeta `android/` está en Git con su configuración; `prebuild` puede sobrescribirla.
- **No actualices dependencias.** `expo install --check` sugiere versiones menores más nuevas; no hacen falta para compilar, y lo probado son las actuales.
- **No crees otra firma** ni cambies `debug.keystore`, `applicationId` o `google-services.json`.
- **No subas a Git** los `.env`, el APK ni el registro del teléfono. **El repositorio es público.**
- No publiques el APK en sitios abiertos: envíalo directamente a quien vaya a probarlo.
- Si hace falta cambiar código, hazlo en una rama aparte y explica el motivo en el informe.
- La ubicación del estudiante **nunca debe enviarse al servidor**. Es una decisión del proyecto; ver `hooks/useMyLocation.ts`.
- No marques una prueba como correcta si no se vio en el teléfono.
