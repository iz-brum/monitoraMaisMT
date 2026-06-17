import React from 'react';
import '../../components/hud/hud.css';

export function ImportPanel({ darkMode, visible, importedLayers, errorMessage, onClose, onOpenPicker, onToggleVisibility, onRemoveLayer }) {
    if (!visible) return null;

    return (
        <div
            className={`import-panel ${darkMode ? 'import-panel--dark' : 'import-panel--light'}`}
            onMouseDown={(event) => event.stopPropagation()}
            onClick={(event) => event.stopPropagation()}
            onWheel={(event) => event.stopPropagation()}
            style={{
                position: 'absolute',
                top: 80,
                right: 10,
                zIndex: 1000,
            }}
        >
            <div className="import-panel__header">
                <div className="import-panel__header-copy">
                    <div className="import-panel__title">Arquivos importados</div>
                    <div className="import-panel__count">{importedLayers.length} camada(s) carregada(s)</div>
                </div>
                <button
                    className="import-panel__close"
                    onClick={onClose}
                    title="Fechar painel"
                    aria-label="Fechar painel"
                >
                    ×
                </button>
            </div>

            <div className="import-panel__body">
                <button
                    className="hud-toggle-btn import-panel__add-button"
                    onClick={onOpenPicker}
                    type="button"
                >
                    Adicionar arquivos
                </button>

                <div className="import-panel__hint">
                    Formatos suportados: GeoJSON, KML e GPX. Shapefile .zip fica preparado para extensao futura.
                </div>

                {errorMessage && (
                    <div className="import-panel__error" role="alert">
                        {errorMessage}
                    </div>
                )}

                <div className="import-panel__list">
                    {importedLayers.length === 0 ? (
                        <div className="import-panel__empty">Nenhuma camada importada ainda.</div>
                    ) : importedLayers.map((item) => (
                        <div key={item.id} className="import-panel__item">
                            <div className="import-panel__item-copy">
                                <div className="import-panel__item-name" title={item.name}>
                                    {item.name}
                                </div>
                                <div className="import-panel__item-status">
                                    {item.visible ? 'Visivel no mapa' : 'Oculta'}
                                </div>
                            </div>
                            <div className="import-panel__actions">
                                <button
                                    className="import-panel__icon-button"
                                    onClick={() => onToggleVisibility(item.id)}
                                    title={item.visible ? 'Ocultar camada' : 'Mostrar camada'}
                                    aria-label={item.visible ? 'Ocultar camada' : 'Mostrar camada'}
                                    type="button"
                                >
                                    👁
                                </button>
                                <button
                                    className="import-panel__icon-button import-panel__icon-button--danger"
                                    onClick={() => onRemoveLayer(item.id)}
                                    title="Remover camada"
                                    aria-label="Remover camada"
                                    type="button"
                                >
                                    🗑
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
