function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

export function syntaxHighlight(obj) {
    try {
        const json = JSON.stringify(obj, null, 2);
        const escaped = escapeHtml(json);

        return escaped
            .replace(/(\"(.*?)\"(?=\s*:))/g, '<span class="json-key">$1</span>')
            .replace(/(\".*?\"(?=,?\n))/g, '<span class="json-string">$1</span>')
            .replace(/\b(true|false|null)\b/g, '<span class="json-boolean">$1</span>')
            .replace(/(-?\d+(?:\.\d+)?)/g, '<span class="json-number">$1</span>');
    } catch (e) {
        return escapeHtml(String(obj));
    }
}