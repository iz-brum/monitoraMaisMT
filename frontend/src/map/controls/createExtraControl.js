import L from 'leaflet';

// Helper to build a simple layer-style toggle control with custom icon.
// title: string shown as tooltip
// iconUrl: relative path to image (in public folder)
// onClick: optional callback invoked when user clicks the button
export function createExtraControl(title, iconUrl, onClick) {
    const ctrl = L.control({ position: 'topright' });
    ctrl.onAdd = function () {
        const container = L.DomUtil.create('div', 'leaflet-control-layers leaflet-control leaflet-control-extra');
        const toggle = L.DomUtil.create('a', 'leaflet-control-layers-toggle', container);
        toggle.href = '#';
        toggle.title = title;
        toggle.setAttribute('role', 'button');
        if (iconUrl) {
            toggle.style.backgroundImage = `url(${iconUrl})`;
            toggle.style.backgroundSize = '30px 30px';
            toggle.style.backgroundPosition = 'center';
            toggle.style.backgroundRepeat = 'no-repeat';
        }
        // keep reference for later state changes
        ctrl._toggleElem = toggle;
        if (onClick) {
            L.DomEvent.on(toggle, 'click', (e) => {
                L.DomEvent.preventDefault(e);
                onClick(toggle);
            });
        }
        return container;
    };
    ctrl.setActive = function (active) {
        if (ctrl._toggleElem) {
            ctrl._toggleElem.style.opacity = active ? '1' : '0.4';
        }
    };
    return ctrl;
}
