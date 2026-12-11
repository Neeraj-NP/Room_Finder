import { useTitle } from '../hooks.js'
import { ErrorBox } from '../components/Status.jsx'

export default function NotFound() {
  useTitle('Page not found')
  return <ErrorBox error={{ status: 404 }} />
}
