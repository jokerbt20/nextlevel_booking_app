import { useState } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { login as loginRequest } from '../api/auth'
import Icon from '../components/Icon'
import Logo from '../components/Logo'
import { Button, Field, InlineError, Input } from '../components/ui'
import { color, font } from '../theme'

export default function LoginScreen() {
  const { login } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState(null)

  async function handleSubmit(e) {
    e.preventDefault()
    if (!username.trim() || !password) {
      setError('Enter your username and password.')
      return
    }
    setError(null)
    setIsLoading(true)
    try {
      const result = await loginRequest(username.trim(), password)
      login(result.accessToken, result.refreshToken, result.user)
    } catch (err) {
      setError(err.message || 'That username and password don’t match. Check them and try again.')
    } finally {
      setIsLoading(false)
    }
  }

  const canSubmit = username.trim() && password && !isLoading

  return (
    <div style={styles.container}>
      <div className="sign-light" aria-hidden="true" />
      <form className="enter" style={styles.form} onSubmit={handleSubmit} noValidate>
        <Logo width={168} />
        <h1 style={styles.title}>Sign in</h1>

        <Field label="Username">
          <Input
            autoCapitalize="none"
            autoCorrect="off"
            autoComplete="username"
            enterKeyHint="next"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </Field>
        <div style={styles.password}>
          <Field label="Password">
            <Input
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              enterKeyHint="go"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={{ paddingRight: 52 }}
            />
          </Field>
          <button
            type="button"
            style={styles.reveal}
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
          >
            <Icon name={showPassword ? 'eyeSlash' : 'eye'} size={22} strokeWidth={1.9} />
          </button>
        </div>

        <InlineError>{error}</InlineError>

        <Button type="submit" full disabled={!canSubmit}>
          {isLoading ? 'Signing in…' : 'Sign in'}
        </Button>

        <p style={styles.footnote}>You stay signed in on this device until you log out.</p>
      </form>
    </div>
  )
}

const styles = {
  container: {
    position: 'relative',
    height: '100%',
    overflowY: 'auto',
    display: 'flex',
    background: color.bg,
    padding: 'calc(var(--inset-top) + 24px) 24px calc(var(--inset-bottom) + 24px)',
  },
  // Auto margins centre it when there is room and let it scroll when the keyboard is up.
  form: { position: 'relative', width: '100%', maxWidth: 380, margin: 'auto', display: 'flex', flexDirection: 'column', gap: 16 },
  title: { ...font.title1, marginTop: 8 },
  password: { position: 'relative' },
  reveal: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 48,
    height: 48,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'transparent',
    border: 'none',
    color: color.muted,
  },
  footnote: { ...font.footnote },
}
