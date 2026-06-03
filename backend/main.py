import os
import sys
import socket
import re
import shutil
import zipfile
from datetime import datetime
from typing import Optional, List
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from converter import convert_pdf_to_md

app = FastAPI(title="PDF to MD API", description="Servicios para convertir archivos PDF a Markdown")

# Habilitar CORS para desarrollo
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # En producción se puede restringir, para local está bien
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Determinar si la app se ejecuta congelada (empaquetada en .EXE) o en modo desarrollo
if getattr(sys, 'frozen', False) and hasattr(sys, '_MEIPASS'):
    # Modo empaquetado .EXE
    BUNDLE_DIR = sys._MEIPASS
    USER_DIR = os.path.dirname(sys.executable)
else:
    # Modo desarrollo estándar
    BUNDLE_DIR = os.path.dirname(os.path.abspath(__file__))
    USER_DIR = BUNDLE_DIR

CONVERSIONS_DIR = os.path.join(USER_DIR, "conversions")
TEMP_DIR = os.path.join(USER_DIR, "temp")
STATIC_DIR = os.path.join(BUNDLE_DIR, "static")

for path in [CONVERSIONS_DIR, STATIC_DIR, TEMP_DIR]:
    os.makedirs(path, exist_ok=True)

def safe_filename(name: str) -> str:
    """Sanitiza el nombre de un archivo."""
    # Eliminar caracteres no permitidos
    name = re.sub(r'[^\w\s.-]', '', name)
    # Reemplazar espacios por guiones bajos
    return re.sub(r'[\s]+', '_', name).strip('_')

def parse_pages(pages_str: str) -> Optional[List[int]]:
    """
    Parsea una cadena como "1, 2, 4-6" a una lista de enteros 0-indexed: [0, 1, 3, 4, 5].
    Retorna None si no hay filtro (procesa todas).
    """
    if not pages_str or not pages_str.strip():
        return None
        
    pages = set()
    # Separar por comas
    parts = pages_str.split(",")
    for part in parts:
        part = part.strip()
        if not part:
            continue
        if "-" in part:
            try:
                start, end = part.split("-")
                start_idx = int(start.strip()) - 1
                end_idx = int(end.strip()) - 1
                if start_idx >= 0 and end_idx >= start_idx:
                    for i in range(start_idx, end_idx + 1):
                        pages.add(i)
            except ValueError:
                pass
        else:
            try:
                idx = int(part) - 1
                if idx >= 0:
                    pages.add(idx)
            except ValueError:
                pass
                
    return sorted(list(pages)) if pages else None

@app.post("/api/convert")
async def convert_pdf(
    file: UploadFile = File(...),
    pages: Optional[str] = Form(None),
    extract_images: Optional[bool] = Form(True)
):
    """
    Sube un archivo PDF y lo convierte a Markdown.
    """
    if not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="El archivo proporcionado no es un PDF válido.")
        
    # Guardar el PDF temporalmente
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    clean_name = safe_filename(os.path.splitext(file.filename)[0])
    folder_name = f"{timestamp}_{clean_name}"
    
    # Carpeta específica para esta conversión
    conversion_folder = os.path.join(CONVERSIONS_DIR, folder_name)
    os.makedirs(conversion_folder, exist_ok=True)
    
    temp_pdf_path = os.path.join(TEMP_DIR, f"{timestamp}_{file.filename}")
    
    try:
        # Guardar archivo subido
        with open(temp_pdf_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
            
        # Parsear páginas
        parsed_pages = parse_pages(pages)
        
        # Convertir a Markdown
        result = convert_pdf_to_md(
            pdf_path=temp_pdf_path,
            output_dir=conversion_folder,
            extract_images=extract_images,
            pages=parsed_pages
        )
        
        # Guardar también el PDF original en la misma carpeta para futuras descargas
        pdf_copy_path = os.path.join(conversion_folder, f"{clean_name}.pdf")
        shutil.copy2(temp_pdf_path, pdf_copy_path)
        
        if result["success"]:
            # Devolver los datos del resultado de conversión
            return JSONResponse(content={
                "success": True,
                "folder_name": folder_name,
                "filename": result["filename"],
                "content": result["content"],
                "images": result["images"],
                "original_filename": file.filename,
                "pages_processed": result["pages_processed"],
                "date": datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            })
        else:
            raise HTTPException(status_code=500, detail=result.get("error", "Error desconocido en la conversión."))
            
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
        
    finally:
        # Eliminar el PDF temporal en la carpeta temp
        if os.path.exists(temp_pdf_path):
            try:
                os.remove(temp_pdf_path)
            except Exception:
                pass

@app.get("/api/history")
def get_history():
    """
    Obtiene la lista de todas las conversiones realizadas en el servidor local.
    """
    history = []
    if not os.path.exists(CONVERSIONS_DIR):
        return history
        
    for item in os.listdir(CONVERSIONS_DIR):
        item_path = os.path.join(CONVERSIONS_DIR, item)
        # Debe ser una carpeta y tener el formato de carpeta de conversión (ej. timestamp_nombre)
        if os.path.isdir(item_path) and "_" in item:
            # Buscar el archivo .md y .pdf
            files = os.listdir(item_path)
            md_file = next((f for f in files if f.endswith(".md")), None)
            pdf_file = next((f for f in files if f.endswith(".pdf")), None)
            
            if md_file:
                # Extraer fecha del nombre de la carpeta (YYYYMMDD_HHMMSS)
                date_str = item.split("_")[0] + "_" + item.split("_")[1]
                try:
                    date_formatted = datetime.strptime(date_str, "%Y%m%d_%H%M%S").strftime("%Y-%m-%d %H:%M:%S")
                except ValueError:
                    date_formatted = "Desconocida"
                
                # Leer un fragmento del markdown para vista previa en el historial
                md_full_path = os.path.join(item_path, md_file)
                try:
                    with open(md_full_path, "r", encoding="utf-8") as f:
                        preview = f.read(200) + "..."
                except Exception:
                    preview = ""
                
                # Verificar si hay imágenes en la carpeta 'images'
                image_folder_path = os.path.join(item_path, "images")
                has_images = os.path.exists(image_folder_path) and len(os.listdir(image_folder_path)) > 0
                
                history.append({
                    "id": item,
                    "folder_name": item,
                    "filename": md_file,
                    "pdf_filename": pdf_file or (md_file.replace(".md", ".pdf")),
                    "date": date_formatted,
                    "preview": preview,
                    "has_images": has_images
                })
                
    # Ordenar por fecha descendente (los más recientes primero)
    history.sort(key=lambda x: x["date"], reverse=True)
    return history

@app.get("/api/download/md/{folder_name}")
def download_md(folder_name: str):
    """
    Descarga el archivo Markdown convertido.
    """
    folder_path = os.path.join(CONVERSIONS_DIR, folder_name)
    if not os.path.exists(folder_path):
        raise HTTPException(status_code=404, detail="Conversión no encontrada.")
        
    md_file = next((f for f in os.listdir(folder_path) if f.endswith(".md")), None)
    if not md_file:
        raise HTTPException(status_code=404, detail="Archivo Markdown no encontrado.")
        
    md_path = os.path.join(folder_path, md_file)
    return FileResponse(md_path, media_type="text/markdown", filename=md_file)

@app.get("/api/download/pdf/{folder_name}")
def download_pdf(folder_name: str):
    """
    Descarga el PDF original guardado en el servidor para visualizarlo.
    """
    folder_path = os.path.join(CONVERSIONS_DIR, folder_name)
    if not os.path.exists(folder_path):
        raise HTTPException(status_code=404, detail="Conversión no encontrada.")
        
    pdf_file = next((f for f in os.listdir(folder_path) if f.endswith(".pdf")), None)
    if not pdf_file:
        raise HTTPException(status_code=404, detail="Archivo PDF no encontrado.")
        
    pdf_path = os.path.join(folder_path, pdf_file)
    # Sin el parámetro filename, o con headers específicos, se mostrará en línea en el iframe
    return FileResponse(
        pdf_path, 
        media_type="application/pdf", 
        headers={"Content-Disposition": f'inline; filename="{pdf_file}"'}
    )


@app.get("/api/download/zip/{folder_name}")
def download_zip(folder_name: str):
    """
    Comprime y descarga la carpeta de conversión completa (Markdown + imágenes).
    """
    folder_path = os.path.join(CONVERSIONS_DIR, folder_name)
    if not os.path.exists(folder_path):
        raise HTTPException(status_code=404, detail="Conversión no encontrada.")
        
    zip_filename = f"{folder_name}.zip"
    zip_path = os.path.join(CONVERSIONS_DIR, zip_filename)
    
    # Crear archivo zip si no existe ya o volver a crearlo para estar actualizado
    with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as zipf:
        for root, dirs, files in os.walk(folder_path):
            for file in files:
                # No incluir archivos comprimidos anteriores dentro del zip
                if file.endswith(".zip"):
                    continue
                file_path = os.path.join(root, file)
                arcname = os.path.relpath(file_path, folder_path)
                zipf.write(file_path, arcname)
                
    return FileResponse(zip_path, media_type="application/zip", filename=zip_filename)

from typing import List
from fastapi import Query

@app.get("/api/download/bulk-zip")
def download_bulk_zip(folders: List[str] = Query(...)):
    """
    Comprime todos los archivos .md de las carpetas especificadas y los descarga en un solo ZIP.
    """
    if not folders:
        raise HTTPException(status_code=400, detail="No se especificaron carpetas.")
        
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    zip_filename = f"conversiones_multiples_{timestamp}.zip"
    zip_path = os.path.join(TEMP_DIR, zip_filename)
    
    with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as zipf:
        added_files = set()
        for folder_name in folders:
            folder_path = os.path.join(CONVERSIONS_DIR, folder_name)
            if os.path.exists(folder_path):
                # Buscar todos los .md (y .pdf si queremos? No, el usuario dijo "todos los md")
                for file in os.listdir(folder_path):
                    if file.endswith(".md"):
                        file_path = os.path.join(folder_path, file)
                        arcname = file
                        # Evitar sobreescribir archivos con el mismo nombre en el ZIP
                        counter = 1
                        while arcname in added_files:
                            name, ext = os.path.splitext(file)
                            arcname = f"{name}_{counter}{ext}"
                            counter += 1
                            
                        zipf.write(file_path, arcname)
                        added_files.add(arcname)
                        
                        # Opcionalmente incluir las imágenes vinculadas a ese MD
                        img_dir = os.path.join(folder_path, "images")
                        if os.path.exists(img_dir):
                            for img_file in os.listdir(img_dir):
                                img_path = os.path.join(img_dir, img_file)
                                img_arcname = f"images/{img_file}"
                                if img_arcname not in added_files:
                                    zipf.write(img_path, img_arcname)
                                    added_files.add(img_arcname)

    return FileResponse(zip_path, media_type="application/zip", filename=zip_filename)

@app.delete("/api/conversions/{folder_name}")
def delete_conversion(folder_name: str):
    """
    Elimina una conversión del servidor local.
    """
    folder_path = os.path.join(CONVERSIONS_DIR, folder_name)
    if not os.path.exists(folder_path):
        raise HTTPException(status_code=404, detail="Conversión no encontrada.")
        
    try:
        shutil.rmtree(folder_path)
        # Eliminar también archivos zip residuales si los hay
        zip_path = os.path.join(CONVERSIONS_DIR, f"{folder_name}.zip")
        if os.path.exists(zip_path):
            os.remove(zip_path)
        return {"success": True, "message": "Conversión eliminada correctamente."}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"No se pudo eliminar: {str(e)}")

# Montar imágenes de las conversiones para poder verlas desde el Frontend
# Si la conversión guarda imágenes en conversions/ID/images/img.png, estarán accesibles en /images/ID/img.png
@app.get("/images/{folder_name}/images/{image_name}")
def get_conversion_image(folder_name: str, image_name: str):
    image_path = os.path.join(CONVERSIONS_DIR, folder_name, "images", image_name)
    if not os.path.exists(image_path):
        raise HTTPException(status_code=404, detail="Imagen no encontrada")
    
    # Determinar tipo de contenido
    ext = os.path.splitext(image_name)[1].lower()
    media_type = "image/png"
    if ext in [".jpg", ".jpeg"]:
        media_type = "image/jpeg"
    elif ext == ".gif":
        media_type = "image/gif"
        
    return FileResponse(image_path, media_type=media_type)

# Servir Frontend
@app.get("/")
def read_root():
    index_path = os.path.join(STATIC_DIR, "index.html")
    if os.path.exists(index_path):
        return FileResponse(index_path)
    return JSONResponse(
        status_code=404,
        content={"message": "El Frontend no está compilado aún. Ejecuta la compilación de Vite."}
    )

# Montar los estáticos al final para evitar interferir con las rutas de la API
try:
    app.mount("/", StaticFiles(directory=STATIC_DIR, html=True), name="static")
except Exception:
    # Si la carpeta static está vacía, no fallar al iniciar
    pass

def get_local_ip() -> str:
    """Obtiene la IP local de la PC en la red Wi-Fi/Ethernet."""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        # No requiere conexión real a internet
        s.connect(('10.255.255.255', 1))
        IP = s.getsockname()[0]
    except Exception:
        IP = '127.0.0.1'
    finally:
        s.close()
    return IP

if __name__ == "__main__":
    import uvicorn
    import webbrowser
    from threading import Timer
    
    # Función para abrir el navegador web automáticamente después de iniciar el servidor
    def open_browser():
        webbrowser.open("http://localhost:8000")
        
    # Programar la apertura del navegador a los 1.5 segundos
    Timer(1.5, open_browser).start()
    
    local_ip = get_local_ip()
    is_frozen = getattr(sys, 'frozen', False)
    
    print("\n" + "="*60)
    print("           PDF A MARKDOWN - SERVIDOR INICIADO")
    print("="*60)
    print(f" * Accede localmente en: http://localhost:8000")
    if local_ip != '127.0.0.1':
        print(f" * Accede desde tu Android en: http://{local_ip}:8000")
        print("   (Asegúrate de estar conectado a la misma red Wi-Fi)")
    print("="*60 + "\n")
    
    # Iniciar servidor FastAPI (0.0.0.0 permite acceso desde Android)
    if is_frozen:
        uvicorn.run(app, host="0.0.0.0", port=8000)
    else:
        uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
