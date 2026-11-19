export function pinInk(hex: string) {
  const channels = [1, 3, 5].map(start => {
    const srgb = parseInt(hex.slice(start, start + 2), 16) / 255;
    return srgb <= .04045 ? srgb / 12.92 : ((srgb + .055) / 1.055) ** 2.4;
  });
  return .2126 * channels[0] + .7152 * channels[1] + .0722 * channels[2] > .179 ? '#000' : '#fff';
}
