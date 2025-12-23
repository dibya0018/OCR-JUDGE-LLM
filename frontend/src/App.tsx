import React, { useEffect, useState } from "react";
import {
  fetchProviders,
  processFiles,
  FileResult,
  LlmModelId,
  OCRProviderId,
  ProviderMeta,
} from "./api";

interface UploadState {
  files: File[];
  isDragging: boolean;
}

export const App: React.FC = () => {
  const [upload, setUpload] = useState<UploadState>({
    files: [],
    isDragging: false,
  });
  const [providers, setProviders] = useState<ProviderMeta[]>([]);
  const [selectedProviders, setSelectedProviders] = useState<OCRProviderId[]>(
    []
  );
  const [llmModel, setLlmModel] = useState<LlmModelId>("gemini-judge");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [results, setResults] = useState<FileResult[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchProviders()
      .then((p) => {
        setProviders(p);
        setSelectedProviders(p.map((x) => x.id));
      })
      .catch((err) => {
        console.error(err);
        setError("Failed to load OCR providers.");
      });
  }, []);

  const handleFilesAdded = (fileList: FileList | null) => {
    if (!fileList) return;
    const files = Array.from(fileList).filter(
      (f) => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf")
    );
    setUpload((prev) => {
      const nextFiles = [...prev.files, ...files];
      if (nextFiles.length > 0) {
        // Update preview to the first file if none selected yet
        setPreviewForFile(nextFiles[0]);
      }
      return { ...prev, files: nextFiles };
    });
  };

  const onDrop: React.DragEventHandler<HTMLDivElement> = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setUpload((prev) => ({ ...prev, isDragging: false }));
    handleFilesAdded(e.dataTransfer.files);
  };

  const onDragOver: React.DragEventHandler<HTMLDivElement> = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!upload.isDragging) {
      setUpload((prev) => ({ ...prev, isDragging: true }));
    }
  };

  const onDragLeave: React.DragEventHandler<HTMLDivElement> = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setUpload((prev) => ({ ...prev, isDragging: false }));
  };

  const toggleProvider = (id: OCRProviderId) => {
    setSelectedProviders((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]
    );
  };

  const handleProcess = async () => {
    setError(null);
    if (upload.files.length === 0) {
      setError("Please add at least one PDF.");
      return;
    }
    if (selectedProviders.length === 0) {
      setError("Please select at least one OCR provider.");
      return;
    }

    setIsProcessing(true);
    try {
      const response = await processFiles(
        upload.files,
        selectedProviders,
        llmModel
      );
      setResults(response.results);
    } catch (err) {
      console.error(err);
      setError(
        err instanceof Error ? err.message : "Failed to process OCR request."
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const clearFiles = () => {
    setUpload({ files: [], isDragging: false });
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setPreviewUrl(null);
    setResults([]);
  };

  const setPreviewForFile = (file: File) => {
    setPreviewUrl((current) => {
      if (current) URL.revokeObjectURL(current);
      return URL.createObjectURL(file);
    });
  };

  return (
    <div className="app-root">
      <header className="app-header">
        <div>
          <h1>Multi-OCR Comparator</h1>
          <p className="subtitle">
            Drag in PDFs, run multiple OCR engines (GeminiOCR, Extend.ai, Chandra,
            Landing AI ADE, Docling, Azure Document Intelligence), and compare
            their accuracy side by side.
          </p>
        </div>
        <div className="header-controls">
          <div className="header-ocr">
            <span className="llm-label">OCR Engines</span>
            {providers.length === 0 ? (
              <span className="muted header-ocr-loading">Loading…</span>
            ) : (
              <div className="header-ocr-chips">
                {providers.map((p) => (
                  <label key={p.id} className="provider-chip">
                    <input
                      type="checkbox"
                      checked={selectedProviders.includes(p.id)}
                      onChange={() => toggleProvider(p.id)}
                    />
                    <span>{p.displayName}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="app-main">
        <section className="card">
          <h2>1. Upload PDFs</h2>
          <div
            className={`dropzone ${upload.isDragging ? "dragging" : ""}`}
            onDrop={onDrop}
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
          >
            <p className="dropzone-title">
              Drop PDF files here or click to browse
            </p>
            <p className="dropzone-subtitle">You can add multiple files.</p>
            <input
              type="file"
              accept="application/pdf"
              multiple
              className="file-input"
              onChange={(e) => handleFilesAdded(e.target.files)}
            />
          </div>
          {upload.files.length > 0 && (
            <div className="file-list">
              <div className="file-list-header">
                <span>{upload.files.length} PDF(s) selected</span>
                <button className="link-button" onClick={clearFiles}>
                  Clear
                </button>
              </div>
              <ul>
                {upload.files.map((file, idx) => (
                  <li key={`${file.name}-${idx}`}>
                    <button
                      type="button"
                      className="file-name-button"
                      onClick={() => setPreviewForFile(file)}
                    >
                      {file.name}
                    </button>
                  </li>
                ))}
              </ul>
              {previewUrl && (
                <div className="pdf-preview">
                  <h4>Preview</h4>
                  <iframe
                    title="PDF preview"
                    src={previewUrl}
                    className="pdf-preview-frame"
                  />
                </div>
              )}
            </div>
          )}
        </section>

        <section className="card">
          <h2>2. OCR JSON</h2>
          {results.length === 0 ? (
            <p className="muted">
              Run OCR to see JSON output for each file and engine.
            </p>
          ) : (
            <div className="results">
              {results.map((file) => (
                <div key={`section2-${file.fileName}`} className="file-card">
                  <div className="file-card-header">
                    <h3>{file.fileName}</h3>
                  </div>
                  <div className="file-card-body">
                    <div className="provider-text">
                      <h4>Full JSON</h4>
                      <pre>{JSON.stringify(file, null, 2)}</pre>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card">
          <h2>3. Run OCR & compare</h2>
          {error && <p className="error">{error}</p>}
          <button
            className="primary-button"
            onClick={handleProcess}
            disabled={isProcessing}
          >
            {isProcessing ? "Processing…" : "Run OCR on all files"}
          </button>

          {results.length > 0 && (
            <div className="results">
              {results.map((file) => (
                <FileResultCard key={file.fileName} file={file} />
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
};

const FileResultCard: React.FC<{ file: FileResult }> = ({ file }) => {
  const [expandedProvider, setExpandedProvider] = useState<string | null>(null);

  return (
    <div className="file-card">
      <div className="file-card-header">
        <h3>{file.fileName}</h3>
      </div>
      <div className="file-card-body">
        <div className="consensus-block">
          <h4>Consensus text (cross-engine)</h4>
          <p className="consensus-text">
            {file.consensusText || "No consensus text available."}
          </p>
        </div>

        <table className="results-table">
          <thead>
            <tr>
              <th>Engine</th>
              <th>Judge score</th>
              <th>Agreement score</th>
              <th>Details</th>
            </tr>
          </thead>
          <tbody>
            {file.providers.map((p) => (
              <tr key={p.provider}>
                <td>{p.provider}</td>
                <td>{(p.judgeScore * 100).toFixed(1)}%</td>
                <td>{(p.agreementScore * 100).toFixed(1)}%</td>
                <td>
                  <button
                    className="link-button"
                    onClick={() =>
                      setExpandedProvider((prev) =>
                        prev === p.provider ? null : p.provider
                      )
                    }
                  >
                    {expandedProvider === p.provider ? "Hide text" : "View text"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {file.providers.map(
          (p) =>
            expandedProvider === p.provider && (
              <div key={p.provider} className="provider-text">
                <h4>OCR text: {p.provider}</h4>
                <pre>{p.text}</pre>
              </div>
            )
        )}
      </div>
    </div>
  );
};


