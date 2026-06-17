import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const antdShellMatchers = [
    '/antd/es/config-provider/',
    '/antd/es/theme/',
    '/antd/es/style/',
    '/antd/es/layout/',
]

const antdDataDisplayMatchers = [
    '/antd/es/grid/',
    '/antd/es/card/',
    '/antd/es/list/',
    '/antd/es/collapse/',
]

const antdNavigationMatchers = [
    '/antd/es/select/',
    '/antd/es/tabs/',
    '/antd/es/pagination/',
    '/antd/es/empty/',
    '/antd/es/skeleton/',
    'rc-select',
    'rc-menu',
    'rc-tabs',
    'rc-virtual-list',
    'rc-pagination',
    'rc-overflow',
    'rc-resize-observer',
]

const antdInteractionMatchers = [
    '/antd/es/button/',
    '/antd/es/modal/',
    '/antd/es/switch/',
    '/antd/es/input/',
    '/antd/es/input-number/',
    '/antd/es/space/',
    '/antd/es/popconfirm/',
    '/antd/es/popover/',
]

const antdSupportMatchers = [
    '/antd/es/_util/',
    '/antd/es/form/',
    '/antd/es/locale/',
    '/antd/es/spin/',
    '/antd/es/tooltip/',
    '/antd/es/message/',
    '/antd/es/notification/',
]

const antdFormsMatchers = [
    'rc-field-form',
    'rc-input',
    'rc-textarea',
    'rc-picker',
    'rc-input-number',
    'rc-mentions',
    'rc-segmented',
]

const antdOverlayMatchers = [
    'rc-dialog',
    'rc-drawer',
    'rc-dropdown',
    'rc-motion',
    'rc-notification',
    'rc-tooltip',
    'rc-trigger',
    '@rc-component/portal',
    '@rc-component/trigger',
    '@rc-component/tour',
]

const antdInfraMatchers = [
    'rc-util',
    '@emotion',
    '@babel/runtime',
    '@ctrl/tinycolor',
    '@ant-design/cssinjs',
    '@ant-design/colors',
    'stylis',
    'react-is',
    'classnames',
    'compute-scroll-into-view',
    'scroll-into-view-if-needed',
]

const reactDomMatchers = [
    '/react-dom/',
    '/scheduler/',
    '/use-sync-external-store/',
]

const mapVendorMatchers = [
    '/leaflet/',
    '/react-leaflet/',
    '/leaflet.markercluster/',
]

function matchesAny(id, matchers) {
    return matchers.some((matcher) => id.includes(matcher))
}

function resolveManualChunk(id) {
    if (id.includes('node_modules')) {
        if (matchesAny(id, antdShellMatchers)) {
            return 'antd-shell'
        }

        if (matchesAny(id, antdDataDisplayMatchers)) {
            return 'antd-data-display'
        }

        if (matchesAny(id, antdNavigationMatchers)) {
            return 'antd-navigation'
        }

        if (matchesAny(id, antdInteractionMatchers)) {
            return 'antd-interactions'
        }

        if (matchesAny(id, antdSupportMatchers)) {
            return 'antd-support'
        }

        if (id.includes('@ant-design/icons')) {
            return 'antd-icons'
        }

        if (matchesAny(id, antdFormsMatchers)) {
            return 'antd-forms'
        }

        if (matchesAny(id, antdOverlayMatchers)) {
            return 'antd-overlays'
        }

        if (matchesAny(id, antdInfraMatchers)) {
            return 'antd-infra'
        }

        if (matchesAny(id, reactDomMatchers)) {
            return 'react-dom-vendor'
        }

        if (id.includes('/antd/')) {
            return 'antd-core'
        }

        if (id.includes('/sweetalert2/')) {
            return 'sweetalert2'
        }

        if (matchesAny(id, mapVendorMatchers)) {
            return 'map-vendor'
        }

        if (id.includes('/recharts/')) {
            return 'charts-vendor'
        }

        if (id.includes('/react-icons/')) {
            return 'icons-vendor'
        }
    }

    if (id.includes('/src/components/ColorScaleEditor.jsx')) {
        return 'color-scale-editor'
    }

    return undefined
}

export default defineConfig({
    plugins: [react()],
    build: {
        chunkSizeWarningLimit: 600,
        rollupOptions: {
            output: {
                manualChunks: resolveManualChunk,
            },
        },
    },
})