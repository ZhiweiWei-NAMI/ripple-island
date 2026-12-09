import { defineIsland } from "../contract.ts";
// Canonical design landmark: 晨苔岛 / 码头营地. The four metre-scale points BELOW
// are a new contributor schema example, not a port of the old layout or a playable island.
// Do not register the separate 潮石试场 prototype as its boss, reward or story progression.
export default defineIsland({
  schema: "ripple.island/v1",
  id: "morning-moss",
  title: "晨苔岛",
  status: "layout",
  entry: { room: "dock-camp", marker: "quay-arrival", yaw: Math.PI * 0.5 },
  rooms: [
    {
      id: "dock-camp",
      label: "码头营地",
      floors: [
        {
          id: "quay-deck",
          outline: [
            [-2, -1.3],
            [1.9, -1.3],
            [2, 1.3],
            [-2, 1.3],
          ],
          y: 0,
          material: "timber",
        },
      ],
      markers: [
        {
          id: "quay-arrival",
          kind: "arrival",
          at: [-1.3, 0.1],
          reach: 0.72,
          label: "码头营地",
        },
        {
          id: "camp-sign",
          kind: "sign",
          at: [1.34, -0.69],
          reach: 0.85,
          label: "营地路牌",
        },
      ],
    },
  ],
});
