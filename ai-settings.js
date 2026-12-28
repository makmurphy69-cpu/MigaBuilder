/* ai-settings.js — keeps the technical AI choices folded away in <details class="ai-settings">, so a tool opens with
 * "what do you want to make?". It opens by itself when a key is needed. */
(function () {
  'use strict';
  if (window.I18N && I18N.phrases) I18N.phrases({
    'AI settings': { es: 'Ajustes de IA', ar: 'إعدادات الذكاء الاصطناعي', zh: 'AI 设置', sw: 'Mipangilio ya AI', sv: 'AI-inställningar', de: 'KI-Einstellungen', pt: 'Configurações de IA', fr: 'Réglages de l’IA' },
    'free, nothing to set up': { es: 'gratis, sin configurar nada', ar: 'مجاني، دون أي إعداد', zh: '免费，无需设置', sw: 'bure, hakuna cha kuweka', sv: 'gratis, inget att ställa in', de: 'kostenlos, nichts einzurichten', pt: 'grátis, nada para configurar', fr: 'gratuit, rien à régler' }
  });
  const st = document.createElement('style');
  st.textContent = '.ai-settings{margin:0 0 20px;border:1px solid rgba(22,32,43,.16);border-radius:4px;background:rgba(255,255,255,.55)}.ai-settings>summary{cursor:pointer;padding:12px;font:600 13.5px "IBM Plex Sans",system-ui,sans-serif;min-height:44px;box-sizing:border-box}.ai-settings>summary small{font-weight:400;opacity:.75}.ai-settings[open]>summary{border-bottom:1px solid rgba(22,32,43,.12);margin-bottom:14px}.ai-settings>.field,.ai-settings>.row{padding:0 12px}';
  document.head.appendChild(st);
  document.querySelectorAll('.ai-settings').forEach(box => {
    const provider = box.querySelector('#provider'), key = box.querySelector('#apiKey'), free = box.querySelector('summary small'); if (!provider) return;
    const show = () => { if (free) free.hidden = provider.value !== 'gemini'; if (provider.value !== 'gemini' && key && !key.value) box.open = true; };
    provider.addEventListener('change', show); show(); setTimeout(show, 1500); // after saved work is put back
    const err = document.getElementById('errorBox'); if (err) new MutationObserver(() => { if (/API key|OpenAI key/i.test(err.textContent)) box.open = true; }).observe(err, { childList: true, characterData: true, subtree: true });
  });
})();
