import React from "react";
import { Droplets, Wind, Hammer } from "lucide-react";
import { Row, Tag, Empty } from "./common";
export default function Repairs({ list, open, prop }) {
  return list.length ? (
    list.map((r) => {
      const Icon = /water|leak|faucet/i.test(r.title)
        ? Droplets
        : /AC |cool|heat/i.test(r.title)
          ? Wind
          : Hammer;
      return (
        <Row
          key={r.id}
          title={r.title}
          sub={prop(r).name}
          left={
            <span className={"tile " + r.priority}>
              <Icon />
            </span>
          }
          right={<Tag>{r.status === "Open" ? r.priority : r.status}</Tag>}
          onClick={() => open("Request details", r)}
        />
      );
    })
  ) : (
    <Empty>No maintenance requests</Empty>
  );
}
