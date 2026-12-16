// Install before the first control is parsed. Capture only carousel actions so
// React cannot replay a click already handled while its bundle was loading.
export const earlyShowcaseScript = `(function(d){
  function handle(e){
    var target=e.target, stage=target.closest && target.closest(".redesign-home-product-stage");
    if(!stage || stage.hasAttribute("data-ready")) return;
    var dots=stage.querySelectorAll(".redesign-home-product-indicators button");
    var panels=stage.querySelectorAll("[data-product-layer]");
    if(dots.length < 2 || panels.length !== dots.length) return;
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
  }
  d.addEventListener("click",handle,true);
  d.addEventListener("keydown",handle,true);
  d.addEventListener("enhe:showcase-ready",finish);
})(document);`;
