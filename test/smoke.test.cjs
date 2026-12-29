const { JSDOM } = require('jsdom');
const fs=require('node:fs');const assert=require('node:assert/strict');
const dom=new JSDOM('<html><head></head><body><div id="card"><div class="full-start-new__buttons"><div class="button--options">Options</div></div></div></body></html>',{runScripts:'outside-only'});
const w=dom.window;
w.eval(fs.readFileSync(require.resolve('jquery'),'utf8'));
const $=w.jQuery;
w.eval(`
window.appready=true;
var event={}; var modal; var active={name:'full_start',controller:{}};
window.requests=[];
var pixel='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
var activateModal=function(){active={name:'modal',controller:{back:modal.onBack,left:function(){},right:function(){}}};};
window.Lampa={
 Listener:{follow:function(n,cb){event[n]=cb;}},
 Storage:{field:function(){return 'ru';},get:function(){return 'ru';}},
 TMDB:{image:function(path){return pixel+'#'+path;},api:function(p){return 'https://api.example.test/'+p;},key:function(){return 'mock';}},
 Reguest:function(){this.clear=function(){};this.timeout=function(){};this.silent=function(url,success,error){requests.push({url:url,success:success,error:error});};},
 Controller:{enabled:function(){return active;},toggle:function(n){active={name:n,controller:{}};},collectionFocus:function(target){$('.focus').removeClass('focus');$(target).addClass('focus');},focus:function(target){$(target).addClass('focus');}},
 Modal:{open:function(p){modal=p;$('<div id="modal"></div>').append(p.html).appendTo('body');activateModal();},update:function(root){$('#modal').empty().append(root);activateModal();},close:function(){$('#modal').remove();}},
 Noty:{show:function(){}}
};
window.emitCard=function(movie,object){$('#card .joi-frames-card-button').remove();event.full({type:'complite',body:$('#card'),data:{movie:movie},object:object});};
window.emitAgain=function(movie,object){event.full({type:'complite',body:$('#card'),data:{movie:movie},object:object});};
window.press=function(s,i){$(s).eq(i||0).trigger('hover:enter');};
`);
w.eval(fs.readFileSync(__dirname+'/../joi-frames.js','utf8'));
w.eval(`
var frames=Array.from({length:22},function(_,i){return {file_path:'/frame'+i+'.jpg',iso_639_1:i===0?'en':null};});
frames.push(frames[1],{file_path:'https://bad.example/x'});
var movie={id:1,title:'Example film',source:'tmdb',images:{backdrops:frames}};
emitCard(movie,{method:'movie'});emitAgain(movie,{method:'movie'});
`);
assert.equal($('.joi-frames-card-button').length,1);
w.press('.joi-frames-card-button');
assert.equal($('.joi-frames-thumb').length,18);
assert.equal(w.requests.length,0);
const thumb = $('.joi-frames-thumb img').first();
assert.equal(w.getComputedStyle(thumb[0]).top,'0px');
assert.equal(w.getComputedStyle(thumb[0]).left,'0px');
assert.match(thumb.attr('src'),/w300/);
thumb.trigger('error');
assert.match(thumb.attr('src'),/w780/);
thumb.trigger('error');
assert.match(thumb.attr('src'),/original/);
thumb.trigger('error');
assert.equal(thumb.parent().hasClass('joi-frames-broken'),true);
assert.match($('.joi-frames-meta').text(),/v1.1.1/);
w.press('.joi-frames-thumb',3);
assert.match($('.joi-frames-meta').text(),/4 \/ 22/);
assert.equal($('body > .joi-frames-fullscreen').length,1);
assert.equal(w.getComputedStyle($('.joi-frames-fullscreen')[0]).position,'fixed');
assert.equal(w.getComputedStyle($('.joi-frames-stage img')[0]).objectFit,'contain');
w.Lampa.Controller.enabled().controller.up();
assert.equal(w.getComputedStyle($('.joi-frames-stage img')[0]).objectFit,'cover');
w.Lampa.Controller.enabled().controller.enter();
assert.equal($('.joi-frames-fullscreen').hasClass('joi-frames-hud-hidden'),true);
w.Lampa.Controller.enabled().controller.down();
assert.equal($('.joi-frames-fullscreen').hasClass('joi-frames-hud-hidden'),false);
w.Lampa.Controller.enabled().controller.right();
assert.match($('.joi-frames-meta').text(),/5 \/ 22/);
assert.equal($('.joi-frames-fullscreen').hasClass('joi-frames-fill'),true);
$('.joi-frames-fit-button').trigger('click');
assert.equal($('.joi-frames-fullscreen').hasClass('joi-frames-fill'),false);
w.Lampa.Controller.enabled().controller.back();
assert.equal($('.joi-frames-thumb').length,18);
assert.equal($('.joi-frames-fullscreen').length,0);
assert.equal($('.joi-frames-thumb.focus .joi-frames-thumb-index').text(),'5');
w.press('.joi-frames-control',0);
assert.equal($('.joi-frames-thumb').length,4);
w.Lampa.Controller.enabled().controller.back();
assert.equal($('#modal').length,0);
w.eval("emitCard({id:42,name:'Example TV',source:'tmdb',first_air_date:'2024-01-01'},{method:'tv'});press('.joi-frames-card-button');");
assert.match(w.requests[0].url,/tv\/42\/images/);
w.requests[0].success({backdrops:[{file_path:'/one.jpg'}]});
assert.equal($('.joi-frames-thumb').length,1);
w.Lampa.Controller.enabled().controller.back();
w.eval("emitCard({id:43,title:'Failure',source:'tmdb'},{method:'movie'});press('.joi-frames-card-button');requests[1].error();");
assert.match($('.joi-frames-message').text(),/Не удалось/);
w.press('.joi-frames-control',0);
assert.equal(w.requests.length,3);
w.Lampa.Controller.enabled().controller.back();
w.requests[2].success({backdrops:[{file_path:'/late.jpg'}]});
assert.equal($('#modal').length,0);
console.log('PASS: card button, deduplication, 18-item page, legacy TV positioning, thumbnail fallback, fullscreen, fit/fill, HUD, viewer arrows, back/focus, pagination, TV API fallback, retry, late-response cleanup.');
