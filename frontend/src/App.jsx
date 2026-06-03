import React, { useState, useEffect, useRef } from 'react';
import { 
  FileText, 
  UploadCloud, 
  Settings, 
  History, 
  Download, 
  Trash2, 
  CheckCircle, 
  XCircle, 
  ExternalLink,
  ChevronRight, 
  Clock, 
  Copy, 
  FileDown, 
  RotateCcw,
  Sparkles,
  Info,
  Layers,
  Play,
  ListTodo,
  AlertCircle
} from 'lucide-react';

export default function App() {
  // Cola de Conversión (Soporte Multi-archivo)
  const [filesQueue, setFilesQueue] = useState([]);
  const [currentQueueIndex, setCurrentQueueIndex] = useState(-1);
  
  // Opciones de conversión
  const [pages, setPages] = useState('');
  const [extractImages, setExtractImages] = useState(true);
  
  // Estados de carga e interfaz
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  
  // Datos de la conversión activa (Previsualización)
  const [markdown, setMarkdown] = useState('');
  const [pdfUrl, setPdfUrl] = useState('');
  const [selectedFolder, setSelectedFolder] = useState('');
  
  // Historial y Notificaciones
  const [history, setHistory] = useState([]);
  const [toasts, setToasts] = useState([]);
  const [dragActive, setDragActive] = useState(false);
  
  const fileInputRef = useRef(null);

  // Cargar historial al iniciar
  useEffect(() => {
    fetchHistory();
  }, []);

  // Agregar notificaciones flotantes
  const addToast = (message, type = 'success') => {
    const id = Date.now();
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4000);
  };

  // Obtener historial del Backend
  const fetchHistory = async () => {
    try {
      const response = await fetch('/api/history');
      if (response.ok) {
        const data = await response.json();
        setHistory(data);
      }
    } catch (error) {
      console.error("Error al obtener historial:", error);
    }
  };

  // Manejar arrastre sobre la zona de carga
  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  // Agregar archivos a la cola
  const addFilesToQueue = (fileList) => {
    const newFiles = Array.from(fileList).filter(
      f => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );

    if (newFiles.length === 0) {
      addToast("Por favor selecciona solo archivos PDF", "error");
      return;
    }

    const newQueueItems = newFiles.map((file, idx) => ({
      id: `${Date.now()}_${idx}_${Math.random().toString(36).substr(2, 5)}`,
      file,
      status: 'pending', // 'pending' | 'processing' | 'completed' | 'error'
      progress: 0,
      errorMsg: '',
      result: null
    }));

    setFilesQueue(prev => [...prev, ...newQueueItems]);
    addToast(`Agregado${newFiles.length > 1 ? 's' : ''} ${newFiles.length} PDF${newFiles.length > 1 ? 's' : ''} a la cola`);
  };

  // Soltar archivos en la zona de drop
  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      addFilesToQueue(e.dataTransfer.files);
    }
  };

  // Seleccionar archivos desde el cuadro de diálogo
  const handleFileChange = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      addFilesToQueue(e.target.files);
    }
  };

  // Iniciar procesamiento secuencial de la cola
  const processQueue = async (e) => {
    if (e) e.preventDefault();
    if (filesQueue.length === 0) return;

    setLoading(true);
    
    // Buscar el primer archivo pendiente
    let startIndex = filesQueue.findIndex(item => item.status === 'pending');
    if (startIndex === -1) {
      // Si no hay pendientes, procesar desde el inicio (o re-procesar los que fallaron)
      startIndex = 0;
    }

    // Procesamiento Secuencial uno por uno para cuidar los recursos de la PC
    for (let i = startIndex; i < filesQueue.length; i++) {
      const currentItem = filesQueue[i];
      if (currentItem.status === 'completed') continue; // Omitir ya listos

      setCurrentQueueIndex(i);
      
      // Marcar ítem como procesando
      setFilesQueue(prev => prev.map((item, idx) => 
        idx === i ? { ...item, status: 'processing', progress: 5 } : item
      ));

      // Simular progreso de carga interactivo por archivo
      let currentProg = 5;
      const progressInterval = setInterval(() => {
        currentProg = Math.min(92, currentProg + Math.floor(Math.random() * 10) + 1);
        setFilesQueue(prev => prev.map((item, idx) => 
          idx === i ? { ...item, progress: currentProg } : item
        ));
      }, 400);

      const formData = new FormData();
      formData.append('file', currentItem.file);
      if (pages) formData.append('pages', pages);
      formData.append('extract_images', extractImages);

      try {
        const response = await fetch('/api/convert', {
          method: 'POST',
          body: formData,
        });

        clearInterval(progressInterval);

        if (response.ok) {
          const data = await response.json();
          
          // Marcar ítem como completado
          setFilesQueue(prev => prev.map((item, idx) => 
            idx === i ? { 
              ...item, 
              status: 'completed', 
              progress: 100,
              result: data 
            } : item
          ));

          // Cargar automáticamente en el previsualizador principal
          setMarkdown(data.content);
          setSelectedFolder(data.folder_name);
          setPdfUrl(`/api/download/pdf/${data.folder_name}`);
          
          addToast(`¡Convertido!: ${currentItem.file.name}`, 'success');
          fetchHistory(); // Actualizar panel de historial lateral
        } else {
          const errorData = await response.json();
          setFilesQueue(prev => prev.map((item, idx) => 
            idx === i ? { 
              ...item, 
              status: 'error', 
              progress: 0,
              errorMsg: errorData.detail || "Error en conversión"
            } : item
          ));
          addToast(`Error al convertir: ${currentItem.file.name}`, 'error');
        }
      } catch (error) {
        clearInterval(progressInterval);
        setFilesQueue(prev => prev.map((item, idx) => 
          idx === i ? { 
            ...item, 
            status: 'error', 
            progress: 0,
            errorMsg: "Error de red"
          } : item
        ));
        addToast(`Error al conectar para: ${currentItem.file.name}`, 'error');
        console.error(error);
      }
    }

    setLoading(false);
    setCurrentQueueIndex(-1);
    addToast("Procesamiento de cola finalizado", "success");
  };

  // Cargar visualización de un archivo completado en la cola
  const handleViewQueueResult = (item) => {
    if (item.status === 'completed' && item.result) {
      setMarkdown(item.result.content);
      setSelectedFolder(item.result.folder_name);
      setPdfUrl(`/api/download/pdf/${item.result.folder_name}`);
      addToast(`Mostrando: ${item.file.name}`);
    }
  };

  // Cargar visualización desde el historial
  const handleSelectHistory = async (item) => {
    setLoading(true);
    
    try {
      const mdResponse = await fetch(`/api/download/md/${item.folder_name}`);
      if (mdResponse.ok) {
        const mdText = await mdResponse.text();
        setMarkdown(mdText);
        setSelectedFolder(item.folder_name);
        setPdfUrl(`/api/download/pdf/${item.folder_name}`);
        addToast(`Cargado del disco: ${item.filename}`);
      } else {
        addToast("Error al cargar la conversión desde el disco.", "error");
      }
    } catch (error) {
      addToast("Error de conexión al cargar historial.", "error");
    } finally {
      setLoading(false);
    }
  };

  // Eliminar elemento de la cola
  const handleRemoveFromQueue = (id) => {
    setFilesQueue(prev => prev.filter(item => item.id !== id));
  };

  // Reintentar archivo con error
  const handleRetryQueueItem = (id) => {
    setFilesQueue(prev => prev.map(item => 
      item.id === id ? { ...item, status: 'pending', progress: 0, errorMsg: '' } : item
    ));
  };

  // Eliminar conversión del historial y disco
  const handleDeleteHistory = async (e, item) => {
    e.stopPropagation();
    if (!confirm(`¿Estás seguro de que deseas eliminar la conversión de "${item.filename}"?`)) {
      return;
    }

    try {
      const response = await fetch(`/api/conversions/${item.folder_name}`, {
        method: 'DELETE'
      });

      if (response.ok) {
        addToast("Conversión eliminada correctamente.");
        if (selectedFolder === item.folder_name) {
          setMarkdown('');
          setPdfUrl('');
          setSelectedFolder('');
        }
        fetchHistory();
      } else {
        addToast("No se pudo eliminar la conversión.", "error");
      }
    } catch (error) {
      addToast("Error al conectar para eliminar.", "error");
    }
  };

  // Copiar todo el Markdown
  const handleCopyMarkdown = () => {
    if (!markdown) return;
    navigator.clipboard.writeText(markdown);
    addToast("Markdown copiado al portapapeles", "success");
  };

  // Descargar ZIP
  const triggerZipDownload = () => {
    if (!selectedFolder) return;
    window.open(`/api/download/zip/${selectedFolder}`, '_blank');
    addToast("Descargando ZIP con imágenes...", "success");
  };

  // Descargar MD
  const triggerMdDownload = () => {
    if (!selectedFolder) return;
    window.open(`/api/download/md/${selectedFolder}`, '_blank');
  };

  // Limpiar cola de archivos
  const handleClearQueue = () => {
    if (loading) {
      addToast("Espera a que finalice el proceso actual", "warning");
      return;
    }
    setFilesQueue([]);
    handleReset();
  };

  // Descargar ZIP con todos los MDs de la cola
  const handleDownloadBulkZip = () => {
    const completedFolders = filesQueue
      .filter(item => item.status === 'completed' && item.result?.folder_name)
      .map(item => item.result.folder_name);
      
    if (completedFolders.length === 0) {
      addToast("No hay archivos convertidos para descargar.", "warning");
      return;
    }
    
    const query = completedFolders.map(f => `folders=${encodeURIComponent(f)}`).join('&');
    window.open(`/api/download/bulk-zip?${query}`, '_blank');
    addToast("Descargando ZIP con todos los archivos...", "success");
  };

  // Limpiar campos individuales
  const handleReset = () => {
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // Parser Personalizado e Interactivo de Markdown
  const parseMarkdown = (mdText) => {
    if (!mdText) return null;
    const lines = mdText.split('\n');
    const elements = [];
    let currentKey = 0;
    
    let inCodeBlock = false;
    let codeLang = '';
    let codeLines = [];
    
    let inTable = false;
    let tableHeader = null;
    let tableRows = [];
    
    let inList = false;
    let listType = null; // 'ul' | 'ol'
    let listItems = [];

    const flushList = () => {
      if (listItems.length > 0) {
        const ListTag = listType;
        elements.push(
          <ListTag key={`list-${currentKey++}`} style={{ marginBottom: '1.2rem', paddingLeft: '1.75rem' }}>
            {listItems.map((item, idx) => (
              <li key={idx} dangerouslySetInnerHTML={{ __html: item }} style={{ marginBottom: '0.35rem' }} />
            ))}
          </ListTag>
        );
        listItems = [];
        inList = false;
      }
    };

    const flushTable = () => {
      if (inTable && (tableHeader || tableRows.length > 0)) {
        elements.push(
          <div className="table-wrapper" key={`table-${currentKey++}`} style={{ overflowX: 'auto', marginBottom: '1.5rem', borderRadius: '8px', border: '1px solid var(--border-light)' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
              {tableHeader && (
                <thead>
                  <tr style={{ background: 'rgba(139, 92, 246, 0.1)', borderBottom: '2px solid var(--border-light)' }}>
                    {tableHeader.map((cell, idx) => (
                      <th key={idx} dangerouslySetInnerHTML={{ __html: cell }} style={{ padding: '0.75rem 1rem', textAlign: 'left', fontWeight: '600', color: '#fff' }} />
                    ))}
                  </tr>
                </thead>
              )}
              <tbody>
                {tableRows.map((row, rIdx) => (
                  <tr key={rIdx} style={{ borderBottom: '1px solid var(--border-light)', background: rIdx % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.01)' }}>
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} dangerouslySetInnerHTML={{ __html: cell }} style={{ padding: '0.75rem 1rem', color: '#e5e7eb' }} />
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
        tableHeader = null;
        tableRows = [];
        inTable = false;
      }
    };

    const parseInline = (text) => {
      if (!text) return '';
      let html = text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      
      // Negritas **text**
      html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
      
      // Cursivas *text*
      html = html.replace(/\*(.*?)\*/g, '<em>$1</em>');
      
      // Código en línea `code`
      html = html.replace(/`(.*?)`/g, '<code>$1</code>');
      
      // Enlaces [text](href)
      html = html.replace(/\[(.*?)\]\((.*?)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer" style="color: var(--color-accent); text-decoration: none;">$1</a>');
      
      // Imágenes ![alt](src)
      html = html.replace(/!\[(.*?)\]\((.*?)\)/g, (match, alt, src) => {
        let finalSrc = src;
        if (src.startsWith('images/')) {
          finalSrc = `/images/${selectedFolder}/${src}`;
        }
        return `<img src="${finalSrc}" alt="${alt}" style="max-width: 100%; border-radius: 8px; margin: 1rem 0; border: 1px solid var(--border-light); box-shadow: 0 4px 12px rgba(0,0,0,0.15);" />`;
      });

      return html;
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      
      // Bloques de código
      if (line.trim().startsWith('```')) {
        if (inCodeBlock) {
          const codeText = codeLines.join('\n');
          elements.push(
            <div key={`code-${currentKey++}`} style={{ position: 'relative', marginBottom: '1.25rem', borderRadius: '8px', border: '1px solid var(--border-light)', overflow: 'hidden' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#0e131f', padding: '0.5rem 1rem', borderBottom: '1px solid var(--border-light)', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                <span style={{ fontFamily: 'Fira Code, monospace', textTransform: 'lowercase' }}>{codeLang || 'texto'}</span>
                <button 
                  onClick={() => {
                    navigator.clipboard.writeText(codeText);
                    addToast("Código copiado al portapapeles");
                  }}
                  style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-light)', color: '#fff', fontSize: '0.75rem', padding: '0.25rem 0.5rem', cursor: 'pointer' }}
                >
                  <Copy size={12} /> Copiar
                </button>
              </div>
              <pre style={{ margin: 0, padding: '1rem', background: '#090d16', overflowX: 'auto' }}>
                <code className="fira-code" style={{ color: '#c7d2fe', fontSize: '0.85rem', lineHeight: '1.5' }}>{codeText}</code>
              </pre>
            </div>
          );
          codeLines = [];
          inCodeBlock = false;
        } else {
          flushList();
          flushTable();
          inCodeBlock = true;
          codeLang = line.replace('```', '').trim();
        }
        continue;
      }
      
      if (inCodeBlock) {
        codeLines.push(line);
        continue;
      }
      
      // Tablas
      if (line.trim().startsWith('|')) {
        flushList();
        inTable = true;
        const cells = line.split('|')
          .map(c => c.trim())
          .filter((_, idx, arr) => idx > 0 && idx < arr.length - 1);
        
        const isSeparator = cells.every(c => /^:?-+:?$/.test(c));
        
        if (isSeparator) {
          continue;
        }
        
        const parsedCells = cells.map(c => parseInline(c));
        
        if (!tableHeader && tableRows.length === 0) {
          tableHeader = parsedCells;
        } else {
          tableRows.push(parsedCells);
        }
        continue;
      } else if (inTable) {
        flushTable();
      }
      
      // Listas
      const ulMatch = line.match(/^[\s]*[-*+]\s+(.*)/);
      const olMatch = line.match(/^[\s]*\d+\.\s+(.*)/);
      
      if (ulMatch) {
        if (inList && listType !== 'ul') flushList();
        inList = true;
        listType = 'ul';
        listItems.push(parseInline(ulMatch[1]));
        continue;
      } else if (olMatch) {
        if (inList && listType !== 'ol') flushList();
        inList = true;
        listType = 'ol';
        listItems.push(parseInline(olMatch[1]));
        continue;
      } else if (inList) {
        if (line.trim() !== '') {
          if (line.startsWith('    ') || line.startsWith('\t')) {
            listItems[listItems.length - 1] += ' <br/> ' + parseInline(line.trim());
            continue;
          } else {
            flushList();
          }
        } else {
          flushList();
        }
      }
      
      // Líneas vacías
      if (line.trim() === '') {
        continue;
      }
      
      // Encabezados
      const headingMatch = line.match(/^(#{1,6})\s+(.*)/);
      if (headingMatch) {
        flushList();
        flushTable();
        const level = headingMatch[1].length;
        const title = headingMatch[2];
        const Tag = `h${level}`;
        
        const style = {
          marginTop: level === 1 ? '1.8rem' : '1.4rem',
          marginBottom: '0.8rem',
          color: '#fff',
          fontWeight: '700',
          borderBottom: level === 1 ? '1px solid var(--border-light)' : 'none',
          paddingBottom: level === 1 ? '0.5rem' : 'none'
        };
        
        elements.push(
          <Tag key={`h-${currentKey++}`} style={style} dangerouslySetInnerHTML={{ __html: parseInline(title) }} />
        );
        continue;
      }
      
      // Citas / Blockquotes
      if (line.trim().startsWith('>')) {
        flushList();
        flushTable();
        const quoteText = line.replace(/^>\s?/, '');
        elements.push(
          <blockquote key={`q-${currentKey++}`} style={{ borderLeft: '4px solid var(--color-primary)', paddingLeft: '1rem', marginLeft: 0, margin: '1rem 0', fontStyle: 'italic', color: 'var(--text-muted)' }} dangerouslySetInnerHTML={{ __html: parseInline(quoteText) }} />
        );
        continue;
      }
      
      // Párrafos normales
      flushList();
      flushTable();
      elements.push(
        <p key={`p-${currentKey++}`} style={{ marginBottom: '1rem', color: '#d1d5db', fontSize: '0.95rem', lineHeight: '1.6' }} dangerouslySetInnerHTML={{ __html: parseInline(line) }} />
      );
    }
    
    flushList();
    flushTable();
    
    return <div className="md-render">{elements}</div>;
  };

  // Calcular métricas de cola
  const queueCompletedCount = filesQueue.filter(item => item.status === 'completed').length;
  const queueErrorCount = filesQueue.filter(item => item.status === 'error').length;
  const queueProcessingCount = filesQueue.filter(item => item.status === 'processing').length;
  const overallProgress = filesQueue.length > 0 
    ? Math.round((filesQueue.reduce((acc, item) => acc + item.progress, 0) / (filesQueue.length * 100)) * 100) 
    : 0;

  return (
    <div className="app-container">
      {/* Notificaciones Flotantes */}
      <div className="toast-container">
        {toasts.map(toast => (
          <div key={toast.id} className={`toast ${toast.type}`}>
            {toast.type === 'success' ? <CheckCircle size={18} /> : <XCircle size={18} />}
            <span>{toast.message}</span>
          </div>
        ))}
      </div>

      {/* Cabecera Premium */}
      <header className="app-header">
        <div className="brand">
          <div className="brand-icon">⚡</div>
          <div>
            <h1 className="brand-title">PDF a Markdown</h1>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Procesador Multi-archivo Ultra Veloz</p>
          </div>
          <span className="brand-badge">Premium v1.1</span>
        </div>
        <div style={{ display: 'flex', gap: '0.75rem' }}>
          <button className="btn btn-secondary btn-sm" onClick={fetchHistory}>
            <RotateCcw size={16} /> Actualizar Historial
          </button>
        </div>
      </header>

      {/* Grid Principal */}
      <main className="main-grid">
        {/* Barra Lateral Izquierda */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          
          {/* Panel de Carga Multi-archivo */}
          <div className="panel">
            <div className="panel-header">
              <h2 className="panel-title">
                <UploadCloud size={20} className="pulse" style={{ color: 'var(--color-primary)' }} /> 
                Subir Archivos
              </h2>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {/* Zona de DropZone */}
              <div 
                className={`dropzone ${dragActive ? 'drag-active' : ''}`}
                onDragEnter={handleDrag}
                onDragOver={handleDrag}
                onDragLeave={handleDrag}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current.click()}
              >
                <input 
                  type="file" 
                  ref={fileInputRef}
                  onChange={handleFileChange}
                  accept=".pdf"
                  multiple
                  style={{ display: 'none' }}
                />
                
                <div className="dropzone-icon">
                  <UploadCloud size={28} />
                </div>
                
                <div>
                  <p style={{ fontWeight: '600', color: '#fff', fontSize: '0.9rem', marginBottom: '0.25rem' }}>
                    Arrastra uno o múltiples PDFs aquí
                  </p>
                  <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    o haz clic para explorar en tu PC (soporta hasta 15+ archivos)
                  </p>
                </div>
              </div>

              {/* Panel de Ajustes */}
              <div className="options-group">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.25rem', color: '#fff', fontSize: '0.85rem', fontWeight: '700' }}>
                  <Settings size={14} style={{ color: 'var(--color-accent)' }} /> Ajustes de conversión
                </div>
                
                <div className="option-item">
                  <label className="option-label">
                    Filtrar Páginas (ej. 1-3, 5)
                  </label>
                  <input 
                    type="text" 
                    className="option-input-text"
                    placeholder="Vacio = todo el documento"
                    value={pages}
                    onChange={(e) => setPages(e.target.value)}
                  />
                  <div style={{ display: 'flex', gap: '0.25rem', alignItems: 'center', color: 'var(--text-muted)', fontSize: '0.65rem', marginTop: '0.1rem' }}>
                    <Info size={10} /> Aplica para todos los PDFs de esta cola
                  </div>
                </div>

                <div className="option-checkbox">
                  <span className="option-label" style={{ color: '#d1d5db' }}>Extraer imágenes y vincularlas</span>
                  <label className="switch">
                    <input 
                      type="checkbox" 
                      checked={extractImages}
                      onChange={(e) => setExtractImages(e.target.checked)}
                    />
                    <span className="slider"></span>
                  </label>
                </div>
              </div>

              {filesQueue.length > 0 && (
                <div style={{ display: 'flex', gap: '0.75rem' }}>
                  <button 
                    onClick={processQueue} 
                    className="btn" 
                    disabled={loading || filesQueue.every(f => f.status === 'completed')}
                    style={{ flex: 1 }}
                  >
                    <Play size={16} /> Procesar Cola ({filesQueue.filter(f => f.status !== 'completed').length})
                  </button>
                  <button 
                    onClick={handleClearQueue} 
                    className="btn btn-secondary" 
                    disabled={loading}
                    style={{ padding: '0.75rem' }}
                    title="Limpiar cola"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Panel de la Cola Activa */}
          {filesQueue.length > 0 && (
            <div className="panel" style={{ flex: 'none', maxHeight: '420px', display: 'flex', flexDirection: 'column' }}>
              <div className="panel-header">
                <h2 className="panel-title" style={{ fontSize: '1rem' }}>
                  <ListTodo size={16} style={{ color: 'var(--color-accent)' }} /> 
                  Cola de Trabajo
                </h2>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', background: 'rgba(255,255,255,0.03)', padding: '0.1rem 0.5rem', borderRadius: '10px', border: '1px solid var(--border-light)' }}>
                    {queueCompletedCount}/{filesQueue.length} Procesados
                  </span>
                  {queueCompletedCount > 0 && (
                    <button 
                      className="btn btn-sm" 
                      onClick={handleDownloadBulkZip}
                      style={{ padding: '0.2rem 0.5rem', fontSize: '0.7rem', background: 'var(--color-success)', color: '#fff' }}
                      title="Descargar todos los MDs en un ZIP"
                    >
                      <FileDown size={12} /> ZIP Todos
                    </button>
                  )}
                </div>
              </div>

              {/* Barra de progreso global del lote */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', paddingBottom: '0.25rem', borderBottom: '1px solid var(--border-light)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  <span>Progreso Lote</span>
                  <span style={{ color: 'var(--color-accent)', fontWeight: '600' }}>{overallProgress}%</span>
                </div>
                <div className="progress-bar-container" style={{ width: '100%', height: '5px' }}>
                  <div className="progress-bar-fill" style={{ width: `${overallProgress}%` }}></div>
                </div>
              </div>

              {/* Lista de archivos en la cola */}
              <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.5rem', paddingRight: '0.25rem', minHeight: '120px' }}>
                {filesQueue.map((item, index) => (
                  <div 
                    key={item.id} 
                    style={{ 
                      display: 'flex', 
                      alignItems: 'center', 
                      justifyContent: 'space-between', 
                      padding: '0.5rem 0.75rem', 
                      background: 'rgba(255,255,255,0.01)', 
                      border: '1px solid var(--border-light)', 
                      borderRadius: '8px',
                      opacity: currentQueueIndex !== -1 && currentQueueIndex !== index ? 0.6 : 1,
                      borderLeftWidth: '3px',
                      borderLeftColor: item.status === 'completed' ? 'var(--color-success)' :
                                      item.status === 'processing' ? 'var(--color-primary)' :
                                      item.status === 'error' ? 'var(--color-error)' : 'var(--text-dark)'
                    }}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.1rem', maxWidth: '70%' }}>
                      <span 
                        style={{ fontSize: '0.8rem', fontWeight: '600', color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', cursor: item.status === 'completed' ? 'pointer' : 'default' }}
                        onClick={() => handleViewQueueResult(item)}
                        title={item.status === 'completed' ? "Haz clic para ver este Markdown en el panel" : ""}
                      >
                        {item.file.name}
                      </span>
                      <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>
                        {(item.file.size / (1024 * 1024)).toFixed(2)} MB
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      {item.status === 'pending' && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                          <Clock size={12} style={{ color: 'var(--text-dark)' }} />
                          <button 
                            className="btn btn-secondary btn-danger" 
                            style={{ padding: '0.15rem', borderRadius: '4px' }}
                            onClick={() => handleRemoveFromQueue(item.id)}
                            disabled={loading}
                          >
                            <Trash2 size={10} />
                          </button>
                        </div>
                      )}

                      {item.status === 'processing' && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          <div className="spinner spinner-cyan" style={{ width: '12px', height: '12px', borderWidth: '1px' }}></div>
                          <span style={{ fontSize: '0.7rem', color: 'var(--color-accent)', fontWeight: '600' }}>{item.progress}%</span>
                        </div>
                      )}

                      {item.status === 'completed' && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <CheckCircle size={14} style={{ color: 'var(--color-success)' }} />
                          <button 
                            className="btn btn-secondary btn-sm" 
                            style={{ padding: '0.15rem 0.35rem', fontSize: '0.65rem', borderRadius: '4px' }}
                            onClick={() => handleViewQueueResult(item)}
                          >
                            Ver
                          </button>
                        </div>
                      )}

                      {item.status === 'error' && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <AlertCircle size={14} style={{ color: 'var(--color-error)' }} title={item.errorMsg} />
                          <button 
                            className="btn btn-secondary btn-sm" 
                            style={{ padding: '0.15rem 0.35rem', fontSize: '0.65rem', borderRadius: '4px' }}
                            onClick={() => handleRetryQueueItem(item.id)}
                          >
                            Reintentar
                          </button>
                          <button 
                            className="btn btn-secondary btn-danger" 
                            style={{ padding: '0.15rem', borderRadius: '4px' }}
                            onClick={() => handleRemoveFromQueue(item.id)}
                          >
                            <Trash2 size={10} />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Panel de Historial Lateral */}
          <div className="panel" style={{ flex: 1, minHeight: '220px' }}>
            <div className="panel-header">
              <h2 className="panel-title">
                <History size={16} style={{ color: 'var(--color-accent)' }} /> 
                Historial en Disco PC
              </h2>
            </div>
            
            {history.length === 0 ? (
              <div className="empty-state" style={{ padding: '1.5rem 0' }}>
                <Clock size={32} className="empty-state-icon" style={{ opacity: 0.3 }} />
                <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>No hay conversiones guardadas aún en esta PC.</p>
              </div>
            ) : (
              <div className="history-list" style={{ maxHeight: '320px' }}>
                {history.map(item => (
                  <div 
                    key={item.id} 
                    className={`history-item ${selectedFolder === item.folder_name ? 'active' : ''}`}
                    onClick={() => handleSelectHistory(item)}
                  >
                    <div className="history-item-header">
                      <span className="history-item-title" title={item.filename}>
                        {item.filename.replace('.md', '')}
                      </span>
                      <span className="history-item-date">{item.date.split(' ')[0]}</span>
                    </div>
                    
                    <p className="history-item-preview">
                      {item.preview || "Sin vista previa disponible."}
                    </p>
                    
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.25rem' }}>
                      <span style={{ fontSize: '0.65rem', background: 'rgba(255,255,255,0.05)', padding: '0.1rem 0.4rem', borderRadius: '4px', border: '1px solid var(--border-light)', color: 'var(--color-accent)', display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                        <Layers size={10} /> {item.has_images ? "Con Imágenes" : "Solo Texto"}
                      </span>
                      <button 
                        className="btn btn-secondary btn-danger btn-sm"
                        style={{ padding: '0.2rem', borderRadius: '4px' }}
                        onClick={(e) => handleDeleteHistory(e, item)}
                        title="Eliminar del disco"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Panel Central/Derecho: Visor e Interacción */}
        <div style={{ position: 'relative' }}>
          
          {/* Pantalla de carga / Barra de Progreso Lote Principal */}
          {loading && currentQueueIndex !== -1 && (
            <div className="loading-overlay">
              <div className="spinner"></div>
              <h3 style={{ color: '#fff', fontWeight: '700', fontSize: '1.25rem' }}>
                Procesando Lote de PDFs...
              </h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                Convirtiendo: "{filesQueue[currentQueueIndex]?.file.name}"
              </p>
              <p style={{ color: 'var(--color-accent)', fontSize: '0.8rem', fontWeight: '600' }}>
                Archivo {currentQueueIndex + 1} de {filesQueue.length}
              </p>
              
              <div style={{ marginTop: '0.5rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.35rem' }}>
                <div className="progress-bar-container">
                  <div className="progress-bar-fill" style={{ width: `${filesQueue[currentQueueIndex]?.progress}%` }}></div>
                </div>
                <span style={{ fontSize: '0.75rem', color: 'var(--color-accent)', fontWeight: '600' }}>
                  {filesQueue[currentQueueIndex]?.progress}% de este archivo
                </span>
              </div>
            </div>
          )}

          {markdown ? (
            <div className="workspace-panels dual">
              
              {/* Panel de Visualización del Markdown */}
              <div className="panel markdown-preview-container">
                <div className="preview-toolbar">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span style={{ fontSize: '0.75rem', background: 'rgba(16,185,129,0.15)', border: '1px solid rgba(16,185,129,0.3)', color: 'var(--color-success)', padding: '0.2rem 0.5rem', borderRadius: '20px', fontWeight: '700' }}>
                      MARKDOWN RENDEREADO
                    </span>
                  </div>
                  
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button className="btn btn-secondary btn-sm" onClick={handleCopyMarkdown} title="Copiar todo el markdown">
                      <Copy size={14} /> Copiar
                    </button>
                    <button className="btn btn-secondary btn-sm" onClick={triggerMdDownload} title="Descargar archivo Markdown">
                      <Download size={14} /> Descargar .MD
                    </button>
                    {history.find(h => h.folder_name === selectedFolder)?.has_images && (
                      <button className="btn btn-sm" onClick={triggerZipDownload} title="Descargar imágenes en un ZIP">
                        <FileDown size={14} /> ZIP Completo
                      </button>
                    )}
                  </div>
                </div>
                
                <div className="preview-area">
                  {parseMarkdown(markdown)}
                </div>
              </div>

              {/* Panel de Visualización del PDF Original Embebido */}
              <div className="panel pdf-preview-container">
                <div className="preview-toolbar">
                  <span style={{ fontSize: '0.75rem', background: 'rgba(6,182,212,0.15)', border: '1px solid rgba(6,182,212,0.3)', color: 'var(--color-accent)', padding: '0.2rem 0.5rem', borderRadius: '20px', fontWeight: '700' }}>
                    PDF ORIGINAL
                  </span>
                  
                  <a 
                    href={pdfUrl} 
                    target="_blank" 
                    rel="noopener noreferrer" 
                    className="btn btn-secondary btn-sm"
                    style={{ fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}
                  >
                    Abrir en pestaña <ExternalLink size={12} />
                  </a>
                </div>
                
                {pdfUrl ? (
                  <iframe 
                    className="pdf-viewer"
                    src={`${pdfUrl}#toolbar=0&navpanes=0`} 
                    title="Visor PDF Original"
                  />
                ) : (
                  <div className="empty-state">
                    <FileText size={48} className="empty-state-icon" />
                    <p>No se pudo cargar el visor PDF.</p>
                  </div>
                )}
              </div>

            </div>
          ) : (
            /* Estado Vacío de Inicio */
            <div className="panel" style={{ height: '650px', justifyContent: 'center', alignItems: 'center' }}>
              <div className="empty-state">
                <div style={{ background: 'rgba(139, 92, 246, 0.05)', width: '96px', height: '96px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyRedirection: 'center', justifyContent: 'center', color: 'var(--color-primary)', marginBottom: '1rem', border: '1px dashed rgba(139, 92, 246, 0.25)', boxShadow: 'var(--shadow-glow)' }}>
                  <FileText size={48} className="pulse" />
                </div>
                <h3 style={{ color: '#fff', fontWeight: '800', fontSize: '1.4rem', fontFamily: 'Outfit' }}>Listo para Convertir</h3>
                <p style={{ maxWidth: '460px', fontSize: '0.9rem', color: 'var(--text-muted)', lineHeight: '1.5' }}>
                  Sube uno o múltiples PDFs en el panel izquierdo. Podrás procesar hasta 15+ archivos en cola de manera secuencial, previsualizar los resultados y descargarlos de forma local en tu PC o Android.
                </p>
                <div style={{ display: 'flex', gap: '1rem', marginTop: '1.25rem', fontSize: '0.8rem', color: 'var(--text-muted)', background: 'rgba(255,255,255,0.01)', border: '1px solid var(--border-light)', padding: '0.75rem 1.25rem', borderRadius: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                    <CheckCircle size={14} style={{ color: 'var(--color-success)' }} /> Cola de Trabajo
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                    <CheckCircle size={14} style={{ color: 'var(--color-success)' }} /> Extracción de Imágenes
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                    <CheckCircle size={14} style={{ color: 'var(--color-success)' }} /> Multi-archivo Seguro
                  </div>
                </div>
              </div>
            </div>
          )}

        </div>
      </main>
    </div>
  );
}
