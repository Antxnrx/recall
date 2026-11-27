import { BrowserRouter, Routes, Route } from 'react-router-dom'
import Home from './pages/Home'
import FolderPage from './pages/Folder'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/folder/:id" element={<FolderPage />} />
      </Routes>
    </BrowserRouter>
  )
}
