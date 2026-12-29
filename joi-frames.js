/* Joi Frames for Lampa — 1.0.0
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
        s.mode = 'gallery';
        var count = s.frames.length;
        var pages = Math.ceil(count / PAGE);
        var page = Math.max(0, Math.min(pages-1, Math.floor((index || 0)/PAGE)));
        var start = page * PAGE;
        var end = Math.min(start+PAGE, count);
        var root = base(s, count + ' · TMDB · ' + lang('Кадры и фоновые изображения', 'Stills and backdrops', 'Кадри й фонові зображення', 'Kadry i tła'));
        var grid = $('<div class="joi-frames-grid"></div>');
        var focus;
        for (var i=start; i<end; i++) {
            (function (idx) {
                var cell = $('<div class="joi-frames-thumb selector"></div>');
                var img = $('<img alt="" draggable="false">');
                img.on('error', function () { cell.addClass('joi-frames-broken'); });
                img.attr('src', picture(s.frames[idx].file_path, 'w780'));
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
    function showViewer(s, index) {
        if (!alive(s)) return;
        s.mode = 'viewer';
        s.index = index;
        var count = s.frames.length;
        var root = base(s, (index+1) + ' / ' + count + ' · TMDB');
        var stage = $('<div class="joi-frames-stage"></div>');
        var img = $('<img alt="" draggable="false">');
        var failure = $('<div class="joi-frames-image-error"></div>').text(lang('Не удалось загрузить изображение', 'Image unavailable', 'Не вдалося завантажити зображення', 'Nie udało się wczytać obrazu')).hide();
        var fallbackTried = false;
        img.on('error', function () {
            if (!fallbackTried) { fallbackTried = true; img.attr('src', picture(s.frames[index].file_path,'w780')); }
            else { img.hide(); failure.show(); }
        });
        img.attr('src', picture(s.frames[index].file_path,'original'));
        stage.append(img, failure);
        root.append(stage);
        var controls = $('<div class="joi-frames-controls joi-frames-view-controls"></div>');
        function previous() { if (s.index > 0) showViewer(s, s.index-1); }
        function next() { if (s.index+1 < count) showViewer(s, s.index+1); }
        if (index > 0) controls.append(button('‹  ' + lang('Назад', 'Previous', 'Назад', 'Wstecz'), previous));
        var back = button(lang('К галерее', 'Gallery', 'До галереї', 'Galeria'), function () { showGallery(s, s.index); });
        controls.append(back);
        if (index+1 < count) controls.append(button(lang('Далее', 'Next', 'Далі', 'Dalej') + '  ›', next));
        root.append(controls);
        setRoot(s, root, back);
        // Current Lampa modal controller allows direct left/right frame navigation.
        // In builds without a public controller object the regular selector buttons still work.
        try {
            var active = L.Controller.enabled();
            if (active && active.name === 'modal' && active.controller) {
                active.controller.left = previous;
                active.controller.right = next;
            }
        } catch (_) {}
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
            '.joi-frames-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.75em;}',
            '.joi-frames-thumb{position:relative;background:#181818;border-radius:.45em;overflow:hidden;outline:0;box-shadow:0 0 0 .12em transparent;min-width:0;cursor:pointer;}',
            '.joi-frames-thumb:before{content:"";display:block;padding-top:56.25%;}',
            '.joi-frames-thumb img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;}',
            '.joi-frames-thumb.focus,.joi-frames-thumb:hover{box-shadow:0 0 0 .15em #fff;}',
            '.joi-frames-thumb-index{position:absolute;right:.45em;bottom:.4em;background:rgba(0,0,0,.68);color:white;padding:.16em .4em;border-radius:.25em;font-size:.7em;}',
            '.joi-frames-broken:after{content:"—";position:absolute;inset:0;display:flex;align-items:center;justify-content:center;}',
            '.joi-frames-controls{display:flex;justify-content:center;flex-wrap:wrap;gap:.5em;margin:1em 0 .3em;}',
            '.joi-frames-control{border-radius:.45em;padding:.6em 1.1em;background:rgba(255,255,255,.1);color:inherit;cursor:pointer;outline:0;text-align:center;}',
            '.joi-frames-control.focus,.joi-frames-control:hover{background:#fff;color:#111;}',
            '.joi-frames-stage{height:64vh;display:flex;align-items:center;justify-content:center;background:#080808;border-radius:.35em;overflow:hidden;}',
            '.joi-frames-stage img{width:100%;height:100%;object-fit:contain;}',
            '.joi-frames-image-error,.joi-frames-message{text-align:center;padding:1.1em;opacity:.8;}',
            '.joi-frames-page{text-align:center;margin-top:.4em;}',
            '@media(max-width:700px){.joi-frames-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:.5em}.joi-frames-stage{height:48vh;}.joi-frames-heading{display:block;}.joi-frames-meta{margin-top:.3em;}}'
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
