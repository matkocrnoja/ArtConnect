import { createBrowserRouter } from "react-router-dom";
import App from "./App";
import ShowNumber from "./Stranice/ShowNumber";
import DashboardShell from "./Stranice/DashboardShell";
import ProtectedRoute from "./Komponente/ProtectedRoute";
import JavnaRuta from "./Komponente/JavnaRuta";
import Registracija from "./Stranice/Registracija";
import Prijava from "./Stranice/Prijava";
import Home from "./Stranice/Home/Home";
import TestUpload from "./Stranice/TestUpload";
import MojePrilike from "./Stranice/MojePrilike/MojePrilike";
import NovaPrilika from "./Stranice/MojePrilike/NovaPrilika";
import UrediPriliku from "./Stranice/MojePrilike/UrediPriliku";
import PrilikaDetalji from "./Stranice/MojePrilike/PrilikaDetalji";
import Postavke from "./Stranice/Postavke/Postavke";
import MojPortfolio from "./Stranice/MojPortfolio";
import NijeDovrseno from "./Stranice/NijeDovrseno";
import OtvorenePrilike from "./Stranice/OtvorenePrilike/OtvorenePrilike";

const Rute = createBrowserRouter([
    {
        path: "/",
        element: <App />,
        children: [
            {
                path: "/",
                element: <Home />,
            },
            {
                path: "/prikazi-broj/:id?",
                element: <ShowNumber />,
            },
            {
                path: "/dashboard",
                element: (
                    <ProtectedRoute>
                        <DashboardShell />
                    </ProtectedRoute>
                ),
            },
            {
                path: "/postavke",
                element: (
                    <ProtectedRoute>
                        <Postavke />
                    </ProtectedRoute>
                ),
            },
            {
                path: "/registracija",
                element: <Registracija />,
            },
            {
                path: "/prijava",
                element: <Prijava />,
            },
            {
                path: "/test-upload",
                element: (
                    <ProtectedRoute>
                        <TestUpload />
                    </ProtectedRoute>
                ),
            },
            {
                path: "/moje-prilike",
                element: (
                    <ProtectedRoute dopusteneUloge={["organizator"]}>
                        <MojePrilike />
                    </ProtectedRoute>
                ),
            },
            {
                path: "/moje-prilike/nova",
                element: (
                    <ProtectedRoute dopusteneUloge={["organizator"]}>
                        <NovaPrilika />
                    </ProtectedRoute>
                ),
            },
            {
                path: "/moje-prilike/:id/uredi",
                element: (
                    <ProtectedRoute dopusteneUloge={["organizator"]}>
                        <UrediPriliku />
                    </ProtectedRoute>
                ),
            },
            {
                path: "/prilike/:id",
                element: <PrilikaDetalji />,
            },
            {
                path: "/moje-prijave",
                element: (
                    <ProtectedRoute>
                        <NijeDovrseno />
                    </ProtectedRoute>
                ),
            },
            {
                path: "/inbox",
                element: (
                    <ProtectedRoute>
                        <NijeDovrseno />
                    </ProtectedRoute>
                ),
            },
            {
                path: "/moj-portfolio",
                element: (
                    <ProtectedRoute dopusteneUloge={["umjetnik"]}>
                        <MojPortfolio />
                    </ProtectedRoute>
                ),
            },
            {
                path: "/otvorene-prilike",
                element: (
                    <JavnaRuta>
                        <OtvorenePrilike />
                    </JavnaRuta>
                )
            },
        ],
    },
]);

export default Rute;
