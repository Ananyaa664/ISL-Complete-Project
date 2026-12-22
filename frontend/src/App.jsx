import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { ApiStatusProvider } from "./context/ApiStatusContext.jsx";
import AppLayout from "./layouts/AppLayout.jsx";
import RecognitionPage from "./features/recognition/RecognitionPage.jsx";
import CommunicatePage from "./features/text-to-isl/CommunicatePage.jsx";
import LearningPage from "./features/learning/LearningPage.jsx";
import DictionaryPage from "./features/dictionary/DictionaryPage.jsx";

function App() {
  return (
    <ApiStatusProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<AppLayout />}>
            <Route index element={<Navigate to="/recognition" replace />} />
            <Route path="/recognition" element={<RecognitionPage />} />
            <Route path="/communicate" element={<CommunicatePage />} />
            <Route path="/learning" element={<LearningPage />} />
            <Route path="/dictionary" element={<DictionaryPage />} />
            <Route path="*" element={<Navigate to="/recognition" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </ApiStatusProvider>
  );
}

export default App;
