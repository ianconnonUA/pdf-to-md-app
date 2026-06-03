import os
import pymupdf4llm
from typing import List, Optional, Dict, Any

def convert_pdf_to_md(
    pdf_path: str,
    output_dir: str,
    extract_images: bool = True,
    pages: Optional[List[int]] = None
) -> Dict[str, Any]:
    """
    Convierte un archivo PDF a formato Markdown (.md) usando pymupdf4llm.
    
    Parámetros:
    - pdf_path: Ruta al archivo PDF original.
    - output_dir: Directorio donde se guardará el Markdown resultante y sus imágenes.
    - extract_images: Booleano para activar/desactivar la extracción de imágenes.
    - pages: Lista opcional de páginas a convertir (0-indexed). Si es None, convierte todo el documento.
    
    Retorna un diccionario con el estado, la ruta del archivo generado y el contenido en MD.
    """
    try:
        if not os.path.exists(pdf_path):
            return {"success": False, "error": f"El archivo PDF no existe en: {pdf_path}"}
            
        os.makedirs(output_dir, exist_ok=True)
        
        # Nombre base del archivo PDF (sin extensión)
        base_name = os.path.splitext(os.path.basename(pdf_path))[0]
        md_filename = f"{base_name}.md"
        md_path = os.path.join(output_dir, md_filename)
        
        # Definir la carpeta de imágenes relativa a la carpeta de salida
        image_folder = "images"
        image_path = os.path.join(output_dir, image_folder)
        
        if extract_images:
            os.makedirs(image_path, exist_ok=True)
        else:
            image_path = None
            
        # Ejecutar la conversión usando pymupdf4llm
        # pymupdf4llm.to_markdown nos devuelve el contenido como string de Markdown
        # y extrae las imágenes a la ruta especificada
        md_content = pymupdf4llm.to_markdown(
            doc=pdf_path,
            pages=pages,
            write_images=extract_images,
            image_path=image_path
        )
        
        # Guardar el contenido Markdown
        with open(md_path, "w", encoding="utf-8") as f:
            f.write(md_content)
            
        # Listar imágenes extraídas
        extracted_images = []
        if extract_images and os.path.exists(image_path):
            extracted_images = [
                f"{image_folder}/{file}"
                for file in os.listdir(image_path)
                if file.lower().endswith(('.png', '.jpg', '.jpeg', '.gif'))
            ]
            
        return {
            "success": True,
            "filename": md_filename,
            "filepath": md_path,
            "content": md_content,
            "images": extracted_images,
            "pages_processed": len(pages) if pages else "Todas"
        }
        
    except Exception as e:
        import traceback
        error_details = traceback.format_exc()
        print(f"Error en convert_pdf_to_md: {e}\n{error_details}")
        return {"success": False, "error": str(e)}
