// Page script: the viewer's "control" data channel on the current peer. Only
// the consent decided for this session applies; a new peer never widens it.
const screenPeerControl = `
let controlChannel;
const attachControl = currentPeer => {
  currentPeer.ondatachannel = event => {
    const channel = event.channel;
    if (surface !== 'monitor' || !config.controlAllowed ||
        channel.label !== 'control' || !channel.ordered || controlChannel) return;
    controlChannel = channel;
    channel.onmessage = message => {
      if (peer !== currentPeer || currentPeer.connectionState !== 'connected' ||
          surface !== 'monitor' || !track ||
          track.muted || track.readyState !== 'live' || channel.readyState !== 'open' ||
          typeof message.data !== 'string' || message.data.length > 8192) return;
      try {
        const input = JSON.parse(message.data);
        if (input?.v === 1) reportPickerEvent('control:' + message.data);
      } catch {
        // The native bridge receives only JSON protocol messages.
      }
    };
    channel.onclose = channel.onerror = () => {
      channel.onmessage = null;
      if (controlChannel !== channel) return;
      controlChannel = undefined;
      reportPickerEvent('control-release');
    };
  };
};
`;

export default screenPeerControl;
