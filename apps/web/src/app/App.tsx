import { Route, Routes } from "react-router-dom";
import { CardsPage } from "../features/cards/PublishCard";
import { DisputeCentre } from "../features/disputes/DisputeCentre";
import { MandatePage } from "../features/mandate/MandatePage";
import { ShopConsole } from "../features/shop/ShopConsole";
import { NotFound } from "../ui/NotFound";
import { Home } from "./Home";
import { Layout } from "./Layout";

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="mandate" element={<MandatePage />} />
        <Route path="shop" element={<ShopConsole />} />
        <Route path="disputes" element={<DisputeCentre />} />
        <Route path="cards" element={<CardsPage />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
