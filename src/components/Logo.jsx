import logo from '../assets/logo.png'
import { radius } from '../theme'

/** The NextLevel sign, on its own dark tile in light and dark mode alike. */
export default function Logo({ width = 148 }) {
  return <img src={logo} width={width} height={Math.round((width * 348) / 356)} alt="NextLevel" style={{ borderRadius: radius.lg }} />
}
