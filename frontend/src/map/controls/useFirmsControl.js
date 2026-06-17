import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { createExtraControl } from './createExtraControl';

// Hook for the FIRMS layer control. currently simple toggle, can be extended
export function useFirmsControl(map, darkMode) {
    const [visible, setVisible] = useState(false);
    const ctrlRef = useRef(null);

    useEffect(() => {
        if (!map) return;
        const ctrl = createExtraControl('FIRMS', '/imgs/icons/layer_focos_calor.png', () => {
            setVisible(v => !v);
        });
        ctrl.addTo(map);
        ctrlRef.current = ctrl;
        ctrl.setActive(visible);
        return () => {
            if (map && ctrl) map.removeControl(ctrl);
        };
    }, [map, darkMode]);

    useEffect(() => {
        if (ctrlRef.current) ctrlRef.current.setActive(visible);
        // future: add/remove FIRMS layer here
    }, [visible]);

    return { visible, setVisible };
}
