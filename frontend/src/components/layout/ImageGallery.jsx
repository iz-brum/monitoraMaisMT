import React, { memo } from 'react';

export const ImageGallery = memo(function ImageGallery({ imagens, imagemModal, setImagemModal }) {
    return (
        <>
            {imagens.length > 0 && (
                <div className="hud-imagens-galeria">
                    {imagens.map((src, idx) => (
                        <img key={idx} src={src} alt={`Imagem ${idx + 1}`} style={{ maxWidth: 200, margin: 8, borderRadius: 2, cursor: 'zoom-in' }} onClick={() => setImagemModal(idx)} />
                    ))}
                </div>
            )}
            {imagemModal !== null && imagens[imagemModal] && (
                <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.9)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1400, cursor: 'zoom-out' }} onClick={() => setImagemModal(null)}>
                    <img src={imagens[imagemModal]} alt="Imagem em tela cheia" style={{ maxWidth: '98%', maxHeight: 900, boxShadow: '0 0 20px #000', borderRadius: 4, background: '#222', objectFit: 'contain' }} draggable onClick={e => e.stopPropagation()} />
                </div>
            )}
        </>
    );
});