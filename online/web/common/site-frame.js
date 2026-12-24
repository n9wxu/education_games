const withoutFrame = { show() {}, hide() {}, joinChat() {}, leaveChat() {} };

// The site serves the frame. Opened anywhere else, the menu's own link has to do.
export async function openSiteFrame({ game, beforeLeaving, fallbackLink }) {
  try {
    const { siteFrame } = await import('/frame/v2/frame.js');
    fallbackLink.hidden = true;
    return siteFrame({ game, beforeLeaving });
  } catch {
    return withoutFrame;
  }
}
