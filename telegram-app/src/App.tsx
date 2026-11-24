import { BrowserRouter, Routes, Route } from 'react-router-dom'
import Home from './pages/Home'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        {/* M1: add Folder and Card routes here */}
        {/* <Route path="/folder/:id" element={<Folder />} /> */}
        {/* <Route path="/card/:id" element={<Card />} /> */}
      </Routes>
    </BrowserRouter>
  )
}
