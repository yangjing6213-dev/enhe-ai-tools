// Static text only. Run before the first button is parsed, even if the Next
// bundles are delayed. Some WeChat WebViews expose only part of the popover API.
export const earlyMobileMenuScript = `(function(d){
  var root=d.documentElement, key="data-enhe-early-menu";
  // The motion library uses the modern API as soon as it starts.
  var media=window.matchMedia, probe=media && media.call(window,"all");
  if(probe && !probe.addEventListener && probe.addListener){
    window.matchMedia=function(query){
      var list=media.call(window,query);
      list.addEventListener=function(type,fn){ if(type==="change") list.addListener(fn); };
      list.removeEventListener=function(type,fn){ if(type==="change") list.removeListener(fn); };
      return list;
    };
  }
  var trigger=d.createElement("button");
  if (!/MicroMessenger/i.test(navigator.userAgent) &&
      "popover" in root && typeof root.showPopover==="function" &&
      "popoverTargetElement" in trigger && "popoverTargetAction" in trigger &&
      window.CSS && CSS.supports && CSS.supports("selector(:popover-open)")) return;

  function close(){ root.removeAttribute(key); }
  function escape(e){ if(e.key==="Escape") close(); }
  function click(e){
    if(!e.target.closest) return;
    var target=e.target, button=target.closest("button[popovertarget]");
    var current=root.getAttribute(key);
    if(button && button.matches(".redesign-menu-trigger,.site-floating-mobile-menu-toggle,.redesign-drawer-close")){
      e.preventDefault();
      e.stopPropagation();
      var next=button.matches(".redesign-menu-trigger") ? "nav" : "quick";
      if(current===next || button.matches(".redesign-drawer-close")) close();
      else root.setAttribute(key,next);
    } else if(current && !target.closest(".redesign-mobile-drawer,.site-floating-mobile-menu")){
      close();
    }
    if(!button && !d.querySelector(".redesign-menu-trigger[popovertarget],.site-floating-mobile-menu-toggle[popovertarget]")){
      d.removeEventListener("click",click,true);
      d.removeEventListener("keydown",escape,true);
    }
  }
  d.addEventListener("click",click,true);
  d.addEventListener("keydown",escape,true);
})(document);`;

export function supportsPopoverSelector() {
  return typeof CSS !== "undefined" && CSS.supports?.("selector(:popover-open)");
}

export function initialMenuOpen(menu: "nav" | "quick", panel: HTMLElement | null) {
  return document.documentElement.getAttribute("data-enhe-early-menu") === menu ||
    !!(panel && supportsPopoverSelector() && panel.matches(":popover-open"));
}

// Keep the early marker until aria-expanded is committed so the announcement
// cannot open between the initial render and the state handoff.
export function finishMenuHandoff(menu: "nav" | "quick") {
  const root = document.documentElement;
  if (root.getAttribute("data-enhe-early-menu") === menu) root.removeAttribute("data-enhe-early-menu");
}
