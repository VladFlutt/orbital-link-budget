# Android TWA / RuStore

Package: `ru.vladflutt.orbital` · versionCode: `1` · versionName: `1.0.0`.

Это оболочка Trusted Web Activity на Android Browser Helper 2.7.4. Минимум Android 7 (API 24). Нужен совместимый браузер; если проверка домена не проходит, библиотека использует обычную Custom Tab.

## Сборка

Нужны JDK 17, Android SDK Platform 36, Build Tools, доступ к Google Maven и Maven Central. Путь SDK задайте в ANDROID_HOME или локальном `local.properties` (не коммитить).

```sh
./gradlew --no-daemon assembleDebug assembleRelease bundleRelease lint
```

При необходимости передайте `-PwebHost=actual-production-host.example`.
URL по умолчанию: `https://orbital-link-budget.vercel.app/`.
Выходы: `app/build/outputs/apk/` и `app/build/outputs/bundle/`.

Проверка реального запуска: установите релизный APK в отдельный эмулятор, затем из корня проекта выполните `ANDROID_SERIAL=emulator-5554 npm run test:android` (подставьте фактический serial; `adb` должен быть в PATH либо задайте ANDROID_HOME). Проверка запускает приложение, проверяет crash-лог и передачу production-адреса браузеру. Она воспроизводит регрессию, при которой DEFAULT_URL был передан как идентификатор ресурса вместо строки. Для этой метаинформации требуется `android:value`, а не `android:resource`.

## Подпись релиза

Для первого выпуска Orbital создан отдельный ключ RSA 3072 с alias `orbital-release`. Публичный SHA-256 сертификата: `95:CE:92:31:8F:A7:A7:05:3F:FA:9E:72:2E:57:F7:E7:2A:EC:67:70:BB:EB:48:3E:24:B8:E8:5D:CF:24:30:56`. Он опубликован в Digital Asset Links. Закрытое хранилище и пароль находятся вне репозитория; для обновлений используйте тот же ключ.

Закрытый ключ, пароль и signing.properties не должны попадать в Git, чат или артефакты CI. Выберите **Build → Generate Signed Bundle / APK** в Android Studio и укажите ваш существующий keystore, alias и пароль локально. Для командной сборки доступны переменные окружения `ORB_KEYSTORE`, `ORB_KEY_ALIAS`, `ORB_STORE_PASSWORD`, `ORB_KEY_PASSWORD`; настройте их в защищённом окружении и не выводите в журнал.

Без этих данных release-сборки создаются **без подписи**. Не публикуйте debug APK и не заменяйте существующий ключ случайно созданным: последующие обновления должны сохранять сертификат.

## Подтверждение домена

1. Получите **публичный SHA-256 отпечаток сертификата**, например из Android Studio или через `keytool -list -v -keystore /path/to/your-keystore -alias your-alias` (пароль вводится в локальном запросе).
2. Из корня PWA выполните `node scripts/assetlinks.js AA:BB:...` с полным отпечатком из 32 байт.
3. Пересоберите и разверните PWA. `https://orbital-link-budget.vercel.app/.well-known/assetlinks.json` должен отдавать HTTP 200 и JSON без авторизации и редиректов.
4. Установите APK, подписанный тем же сертификатом, на Android-устройство с совместимым браузером. Проверьте отсутствие панели Custom Tab и переходы по ссылкам. Debug сертификат не заменяет релизный.

## RuStore

Материалы карточки находятся в `../rustore/`: описание, иконка и три мобильных скриншота. Для developer contact можно использовать production-сайт. Публичная политика приватности доступна через ссылку в приложении.

Перед отправкой: проверьте подпись APK, размер, package, versionCode, реальный запуск и offline после первого открытия. APK подписывается цифровым сертификатом. Для AAB RuStore отдельно настраивает подписи в кабинете — следуйте его текущим требованиям. Используйте APK как первый простой вариант публикации, если у вас нет настроенного AAB-процесса.

Успешная сборка не является публикацией. Подтверждением служат ответ кабинета о принятой версии/модерации и затем публичная карточка приложения после одобрения.
