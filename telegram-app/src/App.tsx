import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom'
import Home from './pages/Home'
import FolderPage from './pages/Folder'
import PeoplePage from './pages/People'
import TabBar from './components/TabBar'

function Layout() {
  const { pathname } = useLocation()
  const showTabs = pathname === '/' || pathname === '/people'

  return (
    <>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/folder/:id" element={<FolderPage />} />
        <Route path="/people" element={<PeoplePage />} />
      </Routes>
      {showTabs && <TabBar />}
    </>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <Layout />
    </BrowserRouter>
  )
}
