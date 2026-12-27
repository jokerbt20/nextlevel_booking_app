import logo from '../assets/logo.webp'

/** The NextLevel sign, on black. The file is transparent. */
export default function Logo({ width = 240 }) {
  return <img src={logo} width={width} height={Math.round((width * 624) / 960)} alt="NextLevel" style={{ display: 'block' }} />
}
