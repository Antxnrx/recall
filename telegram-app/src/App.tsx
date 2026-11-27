import { HashRouter, Route, Routes } from 'react-router-dom'
import FolderPage from './pages/Folder'
import Home from './pages/Home'
import MePage from './pages/Me'
import ReceiptPage from './pages/Receipt'
import RemembersMePage from './pages/RemembersMe'
import SameCardPage from './pages/SameCard'

// Hash routes so deep links from the bot work on a static host: /app/#/receipt/<id>
export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/folder/:id" element={<FolderPage />} />
        <Route path="/me" element={<MePage />} />
        <Route path="/remembers-me" element={<RemembersMePage />} />
        <Route path="/receipt/:id" element={<ReceiptPage />} />
        <Route path="/same-card/:id" element={<SameCardPage />} />
        <Route path="*" element={<Home />} />
      </Routes>
    </HashRouter>
  )
}
