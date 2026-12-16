export const REVIEW_DRAG_THRESHOLD_PX = 35;
export const PRODUCT_AUTO_INTERVAL_MS = 6000;

// Install before the first control is parsed. Capture only carousel actions so
// React cannot replay a click already handled while its bundle was loading.
export const earlyShowcaseScript = `(function(d){
  var root, observer, timer, motion, visible=false, hovered=false;
  function schedule(){
    clearTimeout(timer);
    if(!root) return;
    var running=visible && !d.hidden && !motion.matches && !hovered && !root.contains(d.activeElement);
    root.closest(".redesign-home-products").setAttribute("data-auto-rotating",String(running));
    root.querySelector(".redesign-home-product-content").setAttribute("aria-live",running?"off":"polite");
    if(running) timer=setTimeout(function(){
      if(!root || d.hidden) return;
      show(root,-1,1);
      schedule();
    },${PRODUCT_AUTO_INTERVAL_MS});
  }
  function hover(e){
    if(e.pointerType!=="mouse") return;
    hovered=e.type==="pointerenter";
    schedule();
  }
  function start(){
    if(d.readyState==="loading" || !window.IntersectionObserver) return;
    d.removeEventListener("readystatechange",start);
    var stage=d.querySelector(".redesign-home-product-stage");
    if(!stage || stage.hasAttribute("data-ready") || stage.querySelectorAll("[data-product-layer]").length<2) return;
    root=stage;
    motion=window.matchMedia("(prefers-reduced-motion: reduce)");
    hovered=window.matchMedia("(hover: hover)").matches && root.matches(":hover");
    observer=new IntersectionObserver(function(entries){
      var entry=entries[entries.length-1];
      visible=entry.isIntersecting && entry.intersectionRatio>=0.15;
      schedule();
    },{threshold:[0,0.15]});
    observer.observe(root);
    root.addEventListener("pointerenter",hover);
    root.addEventListener("pointerleave",hover);
    root.addEventListener("focusin",schedule);
    root.addEventListener("focusout",schedule);
    d.addEventListener("visibilitychange",schedule);
    if(motion.addEventListener) motion.addEventListener("change",schedule);
    else if(motion.addListener) motion.addListener(schedule);
  }
  function handle(e){
    var target=e.target, stage=target.closest && target.closest(".redesign-home-product-stage");
    if(!stage || stage.hasAttribute("data-ready")) return;
    var dots=stage.querySelectorAll(".redesign-home-product-indicators button");
    if(dots.length < 2) return;
    var index=-1, delta=0;
    if(e.type==="keydown"){
      if(target.closest("a") || (e.key!=="ArrowLeft" && e.key!=="ArrowRight")) return;
      delta=e.key==="ArrowLeft" ? -1 : 1;
    }else{
      var button=target.closest("button");
      if(!button) return;
      delta=Number(button.getAttribute("data-step"));
      index=Array.prototype.indexOf.call(dots,button);
      if(!delta && index<0) return;
    }
    e.preventDefault();
    e.stopPropagation();
    show(stage,index,delta);
    schedule();
  }
  function show(stage,index,delta){
    var dots=stage.querySelectorAll(".redesign-home-product-indicators button");
    var panels=stage.querySelectorAll("[data-product-layer]");
    if(panels.length !== dots.length) return;
    if(delta){
      var active=stage.querySelector('[data-product-current="true"]');
      index=(Array.prototype.indexOf.call(panels,active)+delta+dots.length)%dots.length;
    }
    for(var i=0;i<dots.length;i++){
      var selected=i===index, panel=panels[i];
      panel.hidden=!selected;
      panel.setAttribute("data-product-current",String(selected));
      panel.setAttribute("aria-current",String(selected));
      dots[i].setAttribute("aria-current",String(selected));
      var image=selected && panel.querySelector("img[data-src]");
      if(image && !image.hasAttribute("src")){
        var source=panel.querySelector("source[data-srcset]");
        if(source){
          if(!source.srcset) source.srcset=source.dataset.srcset;
        }else image.src=image.dataset.src;
      }
      var video=panel.querySelector("video");
      if(!video) continue;
      if(!selected){
        video.autoplay=false;
        video.pause();
      }
      else {
        if(!video.src) video.src=video.getAttribute("data-src");
        video.muted=true;
        var playing=video.play();
        if(playing) playing.catch(function(){});
      }
    }
  }
  function finish(){
    d.removeEventListener("click",handle,true);
    d.removeEventListener("keydown",handle,true);
    d.removeEventListener("enhe:showcase-ready",finish);
    d.removeEventListener("readystatechange",start);
    if(!root) return;
    clearTimeout(timer);
    observer.disconnect();
    root.removeEventListener("pointerenter",hover);
    root.removeEventListener("pointerleave",hover);
    root.removeEventListener("focusin",schedule);
    root.removeEventListener("focusout",schedule);
    d.removeEventListener("visibilitychange",schedule);
    if(motion.removeEventListener) motion.removeEventListener("change",schedule);
    else if(motion.removeListener) motion.removeListener(schedule);
    root.closest(".redesign-home-products").setAttribute("data-auto-rotating","false");
    root.querySelector(".redesign-home-product-content").setAttribute("aria-live","polite");
    root=null;
  }
  d.addEventListener("click",handle,true);
  d.addEventListener("keydown",handle,true);
  d.addEventListener("enhe:showcase-ready",finish);
  if(d.readyState==="loading") d.addEventListener("readystatechange",start);
  else start();
})(document);
(function(d){
  var types=["click","keydown","pointerdown","pointerup","pointercancel"];
  var input={paused:false,steps:0,mode:null,pointer:null};
  function cancel(){ input.pointer=null; }
  function handle(e){
    if(e.type==="pointerup" || e.type==="pointercancel"){
      if(!input.pointer || e.pointerId!==input.pointer.id) return;
      var dx=e.clientX-input.pointer.x;
      input.pointer=null;
      if(e.type==="pointerup" && Math.abs(dx)>${REVIEW_DRAG_THRESHOLD_PX}){
        input.steps+=dx>0 ? -1 : 1;
        input.mode="pointer";
      }
      return;
    }
    var target=e.target;
    if(!target.closest || !target.closest(".redesign-home-reviews")) return;
    if(e.type==="pointerdown"){
      if(!input.pointer) input.pointer={id:e.pointerId,x:e.clientX};
      return;
    }
    if(e.type==="keydown"){
      if(e.key!=="ArrowLeft" && e.key!=="ArrowRight") return;
      input.steps+=e.key==="ArrowLeft" ? -1 : 1;
      input.mode="keyboard";
    }else{
      if(!target.closest(".redesign-home-reviews-rotation")) return;
      input.paused=!input.paused;
    }
    e.preventDefault();
    e.stopPropagation();
  }
  function finish(e){
    types.forEach(function(type){ d.removeEventListener(type,handle,true); });
    d.removeEventListener("visibilitychange",cancel);
    window.removeEventListener("blur",cancel);
    d.removeEventListener("enhe:reviews-ready",finish);
    e.detail(input);
  }
  types.forEach(function(type){ d.addEventListener(type,handle,true); });
  d.addEventListener("visibilitychange",cancel);
  window.addEventListener("blur",cancel);
  d.addEventListener("enhe:reviews-ready",finish);
})(document);`;
