#!/bin/bash
# Script de construcción para plataformas como Render o Railway

# Salir si hay algún error
set -o errexit

# 1. Instalar dependencias del frontend y compilar
echo "=> Compilando Frontend (React/Vite)..."
cd frontend
npm install
npm run build
cd ..

# 2. El frontend ya se compila directamente en backend/static gracias a vite.config.js

# 3. Instalar dependencias de Python
echo "=> Instalando dependencias de Python..."
pip install -r requirements.txt

echo "=> ¡Construcción finalizada exitosamente!"
