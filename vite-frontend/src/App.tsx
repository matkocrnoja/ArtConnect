import "@mantine/core/styles.css";
import "@mantine/notifications/styles.css";
import "@mantine/dates/styles.css";
import { DatesProvider } from "@mantine/dates";
import "dayjs/locale/hr";
import { Outlet } from "react-router-dom";
import { Notifications } from "@mantine/notifications";
import { MantineProvider } from "@mantine/core";
import { ModalsProvider } from "@mantine/modals";

export default function App() {
  return (
    <MantineProvider>
      <DatesProvider settings={{ locale: "hr" }}>
        <Notifications />
        <ModalsProvider>
        <Outlet />
        </ModalsProvider>
      </DatesProvider>
    </MantineProvider>
  );
}
