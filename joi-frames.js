/* Joi Frames for Lampa — 1.1.2
 * Uses Lampa's existing TMDB integration. No separate key, analytics or accounts.
 */
(function () {
    'use strict';
    if (window.__joiFramesInstalled) return;
    if (!window.Lampa || !window.jQuery) return;
    window.__joiFramesInstalled = true;

    var $ = window.jQuery;
    var L = window.Lampa;
    var PAGE = 18;
    var VERSION = '1.1.2';
    var cache = {};
    var cacheKeys = [];
    var current = null;
    var initialized = false;
    var icon = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="3" y="4" width="18" height="16" rx="2" stroke="currentColor" stroke-width="1.8"/><circle cx="8" cy="9" r="1.6" fill="currentColor"/><path d="m3.5 17 5-5 4 4 3.5-4 5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

    function lang(ru, en, uk, pl) {
        var code = '';
        try { code = String(L.Storage.field('language') || L.Storage.get('language', 'ru')).toLowerCase(); } catch (_) {}
        if (code.indexOf('en') === 0) return en;
        if (code.indexOf('uk') === 0 || code.indexOf('ua') === 0) return uk || ru;
        if (code.indexOf('pl') === 0) return pl || en;
        return ru;
    }
    function label() { return lang('Кадры', 'Frames', 'Кадри', 'Kadry'); }
    function toast(msg) { if (L.Noty && L.Noty.show) L.Noty.show(msg); }
    function safePath(path) {
        return typeof path === 'string' && /^\/[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/i.test(path);
    }
    function normalize(items) {
        var known = {}, result = [];
        if (!Array.isArray(items)) return result;
        items.forEach(function (item) {
            if (!item || !safePath(item.file_path) || known[item.file_path]) return;
            known[item.file_path] = true;
            result.push({
                file_path: item.file_path,
                noText: !item.iso_639_1,
                order: result.length
            });
        });
        // Text-free backdrops first; preserve TMDB order within each section.
        return result.sort(function (a,b) { return Number(b.noText)-Number(a.noText) || a.order-b.order; });
    }
    function picture(path, size) {
        if (L.TMDB && typeof L.TMDB.image === 'function') return L.TMDB.image('t/p/' + size + path);
        if (L.Api && typeof L.Api.img === 'function') return L.Api.img(path, size);
        return 'https://image.tmdb.org/t/p/' + size + path;
    }
    function cardRef(movie, object) {
        object = object || {};
        var method = object.method === 'tv' || object.method === 'movie' ? object.method :
            (movie.media_type === 'tv' || movie.first_air_date || movie.number_of_seasons ? 'tv' : 'movie');
        var source = movie.source || object.source;
        var id = movie.tmdb_id || movie.tmdbId;
        // The native CUB API uses the TMDB endpoint and id in its full-card response.
        if (!id && (source === 'tmdb' || source === 'cub' || (!source && object.method))) id = movie.id;
        if (!/^\d+$/.test(String(id || '')) || Number(id) <= 0) return null;
        return { id: String(id), method: method, key: method + ':' + id };
    }
    function saveCache(key, frames) {
        if (!key || !frames.length) return;
        if (!cache[key]) cacheKeys.push(key);
        cache[key] = frames;
        while (cacheKeys.length > 40) delete cache[cacheKeys.shift()];
    }
    function alive(s) {
        return current === s && !s.closed && s.root && document.documentElement.contains(s.root[0]);
    }
    function button(text, fn, extra) {
        var el = $('<div class="joi-frames-control selector"></div>').text(text);
        if (extra) el.addClass(extra);
        el.on('hover:enter', function () { fn(); });
        return el;
    }
    function setRoot(s, root, focus) {
        if (!alive(s)) return;
        s.root = root;
        L.Modal.update(root);
        if (focus && focus.length && L.Controller.collectionFocus) {
            L.Controller.collectionFocus(focus[0], root);
        }
    }
    function base(s, detail) {
        var root = $('<div class="joi-frames-root"></div>');
        var heading = $('<div class="joi-frames-heading"></div>');
        heading.append($('<div class="joi-frames-name"></div>').text(s.title));
        heading.append($('<div class="joi-frames-meta"></div>').text(detail));
        root.append(heading);
        return root;
    }
    function close(s) {
        if (current !== s) return;
        removeViewer(s);
        s.closed = true;
        current = null;
        if (s.request) { try { s.request.clear(); } catch (_) {} }
        L.Modal.close();
        L.Controller.toggle(s.previous || 'content');
        if (s.trigger && document.documentElement.contains(s.trigger[0]) && L.Controller.focus) {
            try { L.Controller.focus(s.trigger[0]); } catch (_) {}
        }
    }
    function status(s, message, retry) {
        s.mode = 'status';
        var root = base(s, 'TMDB');
        root.append($('<div class="joi-frames-message"></div>').text(message));
        var controls = $('<div class="joi-frames-controls"></div>');
        if (retry) controls.append(button(lang('Повторить', 'Retry', 'Повторити', 'Ponów'), function () { load(s); }));
        controls.append(button(lang('Закрыть', 'Close', 'Закрити', 'Zamknij'), function () { close(s); }));
        root.append(controls);
        setRoot(s, root);
    }
    function showGallery(s, index) {
        if (!alive(s)) return;
        removeViewer(s);
        s.mode = 'gallery';
        var count = s.frames.length;
        var pages = Math.ceil(count / PAGE);
        var page = Math.max(0, Math.min(pages-1, Math.floor((index || 0)/PAGE)));
        var start = page * PAGE;
        var end = Math.min(start+PAGE, count);
        var root = base(s, count + ' · TMDB · v' + VERSION + ' · ' + lang('Кадры и фоновые изображения', 'Stills and backdrops', 'Кадри й фонові зображення', 'Kadry i tła'));
        var grid = $('<div class="joi-frames-grid"></div>');
        var focus;
        for (var i=start; i<end; i++) {
            (function (idx) {
                var cell = $('<div class="joi-frames-thumb selector"></div>');
                var img = $('<img alt="" draggable="false">');
                // Smaller thumbnails reduce memory pressure on older TV browsers.
                // Some TMDB proxy configurations do not serve every image size.
                var sizes = ['w300', 'w780', 'original'], attempt = 0;
                img.on('error', function () {
                    attempt++;
                    if (attempt < sizes.length) img.attr('src', picture(s.frames[idx].file_path, sizes[attempt]));
                    else { img.hide(); cell.addClass('joi-frames-broken'); }
                });
                img.attr('src', picture(s.frames[idx].file_path, sizes[attempt]));
                cell.append(img);
                cell.append($('<span class="joi-frames-thumb-index"></span>').text(String(idx+1)));
                cell.on('hover:enter', function () { showViewer(s, idx); });
                grid.append(cell);
                if (idx === index) focus = cell;
            })(i);
        }
        root.append(grid);
        var controls = $('<div class="joi-frames-controls"></div>');
        if (page > 0) controls.append(button(lang('Предыдущая страница', 'Previous page', 'Попередня сторінка', 'Poprzednia strona'), function () { showGallery(s, start-PAGE); }));
        if (page+1 < pages) controls.append(button(lang('Следующая страница', 'Next page', 'Наступна сторінка', 'Następna strona'), function () { showGallery(s, start+PAGE); }));
        controls.append(button(lang('Закрыть', 'Close', 'Закрити', 'Zamknij'), function () { close(s); }));
        root.append(controls);
        if (pages > 1) root.append($('<div class="joi-frames-page"></div>').text((page+1) + ' / ' + pages));
        setRoot(s, root, focus);
    }
    function removeViewer(s) {
        var v = s.viewer;
        if (!v) return;
        s.viewer = null;
        clearTimeout(v.timer);
        if (v.observer) v.observer.disconnect();
        if (v.key) document.removeEventListener('keydown', v.key, true);
        if (v.controller) Object.keys(v.handlers).forEach(function (key) {
            if (v.controller[key] === v.handlers[key]) {
                if (typeof v.saved[key] === 'undefined') delete v.controller[key];
                else v.controller[key] = v.saved[key];
            }
        });
        v.root.remove();
    }
    function revealHUD(v) {
        clearTimeout(v.timer);
        v.root.removeClass('joi-frames-hud-hidden');
        v.timer = setTimeout(function () { v.root.addClass('joi-frames-hud-hidden'); }, 3500);
    }
    function viewerButton(text, fn) {
        return $('<button type="button" class="joi-frames-view-button"></button>').text(text).on('click', function (e) {
            e.preventDefault(); e.stopPropagation(); fn();
        });
    }
    function showViewer(s, index) {
        if (!alive(s)) return;
        s.mode = 'viewer';
        s.index = index;
        var count = s.frames.length;
        var v = s.viewer;
        if (!v) {
            // Keep Lampa's own modal/controller alive while rendering above it,
            // outside the modal scroll container (including on TV WebViews).
            var anchor = $('<div class="joi-frames-view-anchor"></div>');
            var back = button(lang('К галерее', 'Gallery', 'До галереї', 'Galeria'), function () { showGallery(s, s.index); });
            anchor.append(back);
            setRoot(s, anchor, back);
            v = s.viewer = {root: $('<div class="joi-frames-fullscreen" role="dialog" aria-modal="true"></div>'), fill:false, saved:{}, handlers:{}};
            v.root.appendTo('body');
            v.previous = function () { if (!alive(s)) return; if (s.index > 0) showViewer(s, s.index-1); else revealHUD(v); };
            v.next = function () { if (!alive(s)) return; if (s.index+1 < count) showViewer(s, s.index+1); else revealHUD(v); };
            v.back = function () { showGallery(s, s.index); };
            v.fit = function () {
                v.fill = !v.fill;
                v.root.toggleClass('joi-frames-fill', v.fill);
                v.root.find('.joi-frames-fit-button').text(v.fill ? lang('Вписать', 'Fit', 'Вписати', 'Dopasuj') : lang('Заполнить', 'Fill', 'Заповнити', 'Wypełnij'));
                revealHUD(v);
            };
            v.toggleHUD = function () {
                if (v.root.hasClass('joi-frames-hud-hidden')) revealHUD(v);
                else { clearTimeout(v.timer); v.root.addClass('joi-frames-hud-hidden'); }
            };
            v.root.on('mousemove', function () { revealHUD(v); });
            v.root.on('click', function (e) { e.stopPropagation(); v.toggleHUD(); });
            try {
                var active = L.Controller.enabled();
                if (active && active.name === 'modal' && active.controller) {
                    v.controller = active.controller;
                    v.handlers = {left:v.previous, right:v.next, up:v.fit, down:function () { revealHUD(v); }, enter:v.toggleHUD};
                    Object.keys(v.handlers).forEach(function (key) {
                        v.saved[key] = v.controller[key];
                        v.controller[key] = v.handlers[key];
                    });
                }
            } catch (_) {}
            // Some forks do not expose modal controller functions.
            if (!v.controller) {
                v.key = function (e) {
                    var fn = {37:v.previous,39:v.next,38:v.fit,40:function(){revealHUD(v);},13:v.toggleHUD}[e.keyCode];
                    if (fn && alive(s)) { e.preventDefault(); e.stopImmediatePropagation(); fn(); }
                };
                document.addEventListener('keydown', v.key, true);
            }
            if (window.MutationObserver) {
                v.observer = new window.MutationObserver(function () {
                    if (!alive(s)) {
                        removeViewer(s);
                        if (current === s) { s.closed = true; current = null; }
                    }
                });
                v.observer.observe(document.body, {childList:true, subtree:true});
            }
        }
        var stage = $('<div class="joi-frames-stage"></div>');
        var img = $('<img alt="" draggable="false">');
        var failure = $('<div class="joi-frames-image-error"></div>').text(lang('Не удалось загрузить изображение', 'Image unavailable', 'Не вдалося завантажити зображення', 'Nie udało się wczytać obrazu')).hide();
        var fallbackTried = false;
        img.on('error', function () {
            if (!fallbackTried) { fallbackTried = true; img.attr('src', picture(s.frames[index].file_path,'w780')); }
            else { img.hide(); failure.show(); revealHUD(v); }
        });
        img.attr('src', picture(s.frames[index].file_path,'original'));
        stage.append(img, failure);
        var heading = $('<div class="joi-frames-view-heading joi-frames-hud"></div>');
        heading.append($('<div class="joi-frames-name"></div>').text(s.title));
        heading.append($('<div class="joi-frames-meta"></div>').text((index+1) + ' / ' + count + ' · TMDB'));
        var controls = $('<div class="joi-frames-view-controls joi-frames-hud"></div>');
        controls.append(viewerButton('‹  ' + lang('Назад', 'Previous', 'Назад', 'Wstecz'), v.previous).prop('disabled', index === 0));
        controls.append(viewerButton(lang('К галерее', 'Gallery', 'До галереї', 'Galeria'), v.back));
        controls.append(viewerButton(v.fill ? lang('Вписать', 'Fit', 'Вписати', 'Dopasuj') : lang('Заполнить', 'Fill', 'Заповнити', 'Wypełnij'), v.fit).addClass('joi-frames-fit-button'));
        controls.append(viewerButton(lang('Далее', 'Next', 'Далі', 'Dalej') + '  ›', v.next).prop('disabled', index+1 === count));
        v.root.empty().append(stage, heading, controls);
        revealHUD(v);
    }
    function load(s) {
        if (!alive(s)) return;
        if (s.request) { try { s.request.clear(); } catch (_) {} s.request = null; }
        var movie = s.movie, ref = s.ref;
        var embedded = normalize(movie.images && movie.images.backdrops);
        if (embedded.length) {
            s.frames = embedded; if (ref) saveCache(ref.key, embedded); showGallery(s, 0); return;
        }
        if (ref && cache[ref.key]) { s.frames = cache[ref.key]; showGallery(s, 0); return; }
        function finish(items, failed) {
            if (!alive(s)) return;
            var frames = normalize(items);
            if (!frames.length && safePath(movie.backdrop_path)) frames = normalize([{file_path:movie.backdrop_path}]);
            if (frames.length) {
                s.frames = frames;
                if (ref && !failed) saveCache(ref.key, frames);
                showGallery(s, 0);
            } else status(s, failed ?
                lang('Не удалось получить кадры из TMDB. Проверь соединение и настройки источника.', 'Could not load TMDB images. Check your connection.', 'Не вдалося отримати кадри з TMDB.', 'Nie udało się pobrać kadrów z TMDB.') :
                lang('Пока нет доступных кадров для этой карточки.', 'No images are available for this title.', 'Для цієї картки поки немає кадрів.', 'Brak dostępnych zdjęć.'), failed);
        }
        if (!ref || !L.TMDB || !L.TMDB.api || !L.TMDB.key || !L.Reguest) { finish([], false); return; }
        status(s, lang('Загружаем кадры…', 'Loading images…', 'Завантажуємо кадри…', 'Wczytywanie kadrów…'), false);
        try {
            var request = new L.Reguest();
            s.request = request;
            if (request.timeout) request.timeout(12000);
            var url = L.TMDB.api(ref.method + '/' + ref.id + '/images?api_key=' + encodeURIComponent(L.TMDB.key()));
            // The request does not override Lampa's configured TMDB proxy.
            request.silent(url, function (data) {
                if (s.request === request) finish(data && data.backdrops, false);
            }, function () { if (s.request === request) finish([], true); });
        } catch (_) { finish([], true); }
    }
    function open(movie, object, trigger) {
        if (!L.Modal || !L.Modal.update || !L.Controller) {
            toast(lang('Обнови Lampa для просмотра кадров.', 'Update Lampa to browse frames.', 'Онови Lampa.', 'Zaktualizuj Lampę.')); return;
        }
        if (current && !current.closed && alive(current)) return;
        if (current) removeViewer(current);
        var active = L.Controller.enabled ? L.Controller.enabled() : null;
        var s = {
            movie: movie, ref: cardRef(movie, object), trigger: trigger,
            previous: active && active.name || 'content',
            title: movie.title || movie.name || movie.original_title || movie.original_name || label(),
            root: null, closed: false, mode: 'status', frames: []
        };
        s.root = base(s, 'TMDB');
        s.root.append($('<div class="joi-frames-message"></div>').text(lang('Загружаем кадры…', 'Loading images…', 'Завантажуємо кадри…', 'Wczytywanie kadrów…')));
        current = s;
        L.Modal.open({
            title: label(), html: s.root, size:'full', mask:false,
            onBack:function () { if (s.mode === 'viewer') showGallery(s, s.index); else close(s); }
        });
        load(s);
    }
    function init() {
        if (initialized) return;
        initialized = true;
        var css = [
            '.joi-frames-root{padding:.35em .4em 1em;color:inherit;}',
            '.joi-frames-heading{display:flex;align-items:baseline;justify-content:space-between;gap:.7em;flex-wrap:wrap;margin:0 0 .7em;}',
            '.joi-frames-name{font-size:1.13em;font-weight:600;min-width:0;overflow-wrap:break-word;}',
            '.joi-frames-meta,.joi-frames-page{font-size:.77em;opacity:.72;}',
            '.joi-frames-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:.7em;height:72vh;max-height:72vh;overflow-y:auto;align-content:start;overscroll-behavior:contain;}',
            '.joi-frames-thumb{position:relative;background:#181818;border-radius:.45em;overflow:hidden;outline:0;box-shadow:0 0 0 .12em transparent;min-width:0;cursor:pointer;}',
            '.joi-frames-thumb:before{content:"";display:block;padding-top:56.25%;}',
            '.joi-frames-thumb img{position:absolute;top:0;left:0;right:0;bottom:0;display:block;width:100%;height:100%;max-width:none;max-height:none;object-fit:cover;}',
            '.joi-frames-thumb.focus,.joi-frames-thumb:hover{box-shadow:0 0 0 .15em #fff;}',
            '.joi-frames-thumb-index{position:absolute;right:.45em;bottom:.4em;background:rgba(0,0,0,.68);color:white;padding:.16em .4em;border-radius:.25em;font-size:.7em;}',
            '.joi-frames-broken:after{content:"—";position:absolute;top:0;left:0;right:0;bottom:0;display:flex;align-items:center;justify-content:center;}',
            '.joi-frames-controls{display:flex;justify-content:center;flex-wrap:wrap;gap:.5em;margin:1em 0 .3em;}',
            '.joi-frames-control{border-radius:.45em;padding:.6em 1.1em;background:rgba(255,255,255,.1);color:inherit;cursor:pointer;outline:0;text-align:center;}',
            '.joi-frames-control.focus,.joi-frames-control:hover{background:#fff;color:#111;}',
            '.joi-frames-fullscreen{position:fixed;top:0;right:0;bottom:0;left:0;z-index:2147483640;background:#000;color:#fff;overflow:hidden;box-sizing:border-box;}',
            '.joi-frames-stage{position:absolute;top:0;right:0;bottom:0;left:0;display:flex;align-items:center;justify-content:center;background:#000;overflow:hidden;}',
            '.joi-frames-stage img{display:block;width:100%;height:100%;max-width:none;max-height:none;object-fit:contain;}',
            '.joi-frames-fill .joi-frames-stage img{object-fit:cover;}',
            '.joi-frames-view-heading{position:absolute;top:0;left:0;right:0;display:flex;justify-content:space-between;align-items:center;padding:1em 1.4em;background:linear-gradient(rgba(0,0,0,.8),transparent);pointer-events:none;}',
            '.joi-frames-view-controls{position:absolute;bottom:0;left:0;right:0;display:flex;justify-content:center;flex-wrap:wrap;gap:.5em;padding:1.6em 1em 1em;background:linear-gradient(transparent,rgba(0,0,0,.8));}',
            '.joi-frames-view-button{font:inherit;font-size:.8em;color:white;background:rgba(30,30,30,.82);border:1px solid rgba(255,255,255,.35);border-radius:.5em;padding:.6em 1em;cursor:pointer;}',
            '.joi-frames-view-button:disabled{opacity:.35;cursor:default;}',
            '.joi-frames-view-button:focus,.joi-frames-view-button:hover{background:#fff;color:#111;outline:0;}',
            '.joi-frames-hud{transition:opacity .2s;}',
            '.joi-frames-hud-hidden .joi-frames-hud{opacity:0;pointer-events:none;}',
            '.joi-frames-image-error,.joi-frames-message{text-align:center;padding:1.1em;opacity:.8;}',
            '.joi-frames-page{text-align:center;margin-top:.4em;}',
            '@media(max-width:700px){.joi-frames-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:.5em}.joi-frames-heading{display:block;}.joi-frames-meta{margin-top:.3em;}}'
        ].join('\n');
        $('<style id="joi-frames-style"></style>').text(css).appendTo('head');

        L.Listener.follow('full', function (e) {
            if (!e || (e.type !== 'complite' && e.type !== 'complete')) return;
            var movie = e.data && e.data.movie, root;
            if (!movie || movie.adult || movie.blocked) return;
            try { root = e.body ? $(e.body) : $(e.object.activity.render()); } catch (_) { return; }
            if (!root.length || root.find('.joi-frames-card-button').length) return;
            var row = root.find('.full-start-new__buttons').first();
            if (!row.length) row = root.find('.full-start__buttons').first();
            if (!row.length) return;
            var b = $('<div class="full-start__button selector joi-frames-card-button"></div>');
            b.append($(icon), $('<span></span>').text(label()));
            b.on('hover:enter', function () { open(movie, e.object, b); });
            var options = row.find('.button--options').first();
            if (options.length) b.insertBefore(options); else row.append(b);
        });
    }
    if (window.appready) init();
    else L.Listener.follow('app', function (e) { if (e.type === 'ready') init(); });
})();
