#===============================================================================
# RTK - Script de build et de préparation de release
# Usage: .\scripts\build-release.ps1
#===============================================================================

$ErrorActionPreference = 'Stop'
$ROOT = Resolve-Path "$PSScriptRoot\.."
Set-Location $ROOT

Write-Host "=== RTK Build Release ===" -ForegroundColor Cyan

#-------------------------------------------------------------------------------
# 1. Vérifier la présence de node_modules
#-------------------------------------------------------------------------------
if (-not (Test-Path "node_modules")) {
    Write-Host "Installation des dépendances racine..." -ForegroundColor Yellow
    npm install
}

#-------------------------------------------------------------------------------
# 2. Build client PWA
#-------------------------------------------------------------------------------
Write-Host "Build du client PWA (@rtc/client)..." -ForegroundColor Yellow
cd "$ROOT/packages/client"
if (-not (Test-Path "node_modules")) {
    npm install
}
npm run build

#-------------------------------------------------------------------------------
# 3. Build serveur
#-------------------------------------------------------------------------------
Write-Host "Build du serveur (@rtk/server)..." -ForegroundColor Yellow
cd "$ROOT/packages/server"
if (-not (Test-Path "node_modules")) {
    npm install
}
npx tsc

#-------------------------------------------------------------------------------
# 4. Générer .env.example s'il n'existe pas
#-------------------------------------------------------------------------------
$ENV_FILE = "$ROOT/packages/server/.env"
$ENV_EXAMPLE = "$ROOT/packages/server/.env.example"
if (-not (Test-Path $ENV_EXAMPLE)) {
    Write-Host "Création de packages/server/.env.example..." -ForegroundColor Yellow
    @"
PORT=3333
HOST=0.0.0.0
DATABASE_URL=./dev.sqlite
JWT_SECRET=rtk-dev-secret-change-in-production
"@ | Out-File -FilePath $ENV_EXAMPLE -Encoding utf8
}

#-------------------------------------------------------------------------------
# 5. Résumé
#-------------------------------------------------------------------------------
Write-Host "`n=== Build terminé avec succès ===" -ForegroundColor Green
Write-Host "Client PWA : $ROOT/packages/client/dist/" -ForegroundColor Green
Write-Host "Serveur    : $ROOT/packages/server/dist/" -ForegroundColor Green
Write-Host "`n=== Prochaines étapes (à faire manuellement) ===" -ForegroundColor Cyan
Write-Host "1. Héberger le dossier packages/client/dist/ sur un hébergement statique"
Write-Host "   (GitHub Pages, Netlify, Vercel, Firebase Hosting, etc.)"
Write-Host "   -> noter l'URL publique du PWA"
Write-Host ""
Write-Host "2. Aller sur https://www.pwabuilder.com"
Write-Host "   - Saisir l'URL publique du PWA"
Write-Host "   - Sélectionner Android -> générer l'APK TWA"
Write-Host "   - Télécharger l'APK"
Write-Host ""
Write-Host "3. Déployer le serveur sur une machine avec IP publique fixe"
Write-Host "   - Copier packages/server/.env.example vers packages/server/.env"
Write-Host "   - Ajuster DATABASE_URL, JWT_SECRET, PORT, HOST"
Write-Host "   - Lancer le serveur (npm start ou node dist/index.js)"
Write-Host ""
Write-Host "4. Installer l'APK sur l'émulateur / appareil client"
Write-Host "   adb install chemin/vers/votre-app.apk"
Write-Host ""
Write-Host "5. Tester : ouvrir l'app, scanner un QR /t/:qr_token"
Write-Host "   Vérifier que le menu se charge via http://<ip-serveur>:3333/t/:qr_token"
