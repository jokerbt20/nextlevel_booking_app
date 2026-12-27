import logo from '../assets/logo.png'

/**
 * The NextLevel sign. Extra contrast drops the image's own dark tile to pure
 * black and `screen` removes it, so the neon sits straight on the page.
 */
export default function Logo({ width = 148 }) {
  return (
    <img
      src={logo}
      width={width}
      height={Math.round((width * 348) / 356)}
      alt="NextLevel"
      style={{ filter: 'contrast(1.45)', mixBlendMode: 'screen' }}
    />
  )
}
