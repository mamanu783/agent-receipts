import { Route, Routes } from "react-router-dom";
import { CardsPage } from "../features/cards/PublishCard";
import { DisputeCentre } from "../features/disputes/DisputeCentre";
import { MandatePage } from "../features/mandate/MandatePage";
import { PublicReceipt } from "../features/receipt/PublicReceipt";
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
        {/* One route for the list and an opened receipt, so the key file held in memory survives opening one. */}
        <Route path="disputes/:bundleHash?" element={<DisputeCentre />} />
        <Route path="r/:bundleHash" element={<PublicReceipt />} />
        <Route path="cards" element={<CardsPage />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
