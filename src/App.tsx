import { Routes, Route } from 'react-router'
import TitleScreen from './pages/TitleScreen'
import GameScreen from './pages/GameScreen'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<TitleScreen />} />
      <Route path="/game" element={<GameScreen />} />
    </Routes>
  )
}
