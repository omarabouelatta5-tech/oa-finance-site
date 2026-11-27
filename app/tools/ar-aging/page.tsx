import type { Metadata } from "next";
import { Link } from "@/lib/link";
import { PageHero } from "@/components/sections";
import { Arrow } from "@/components/ui";
import AgingTool from "@/components/AgingTool";

export const metadata: Metadata = {
  title: "Free tool: AR aging report",
  description:
    "Paste your open invoices and get an accounts receivable aging report by customer in seconds. Runs in your browser; nothing is uploaded.",
};

export default function Page() {
  return (
    <>
      <PageHero kicker="Free tool" title={<>AR aging report, <em>in seconds.</em></>} tint="teal">
        Paste your open invoices or open a CSV file. You get the aging by customer in five buckets, ready to download.
        Everything is calculated in your browser.
      </PageHero>
      <section className="demo-sec">
        <div className="wrap">
          <AgingTool />
          <div className="demo-grid">
            <div className="demo-card">
              <h3>What it needs</h3>
              <p>Three columns: Customer, Due date and Open amount. An Invoice column is optional. Credit notes can be negative.</p>
            </div>
            <div className="demo-card">
              <h3>How it ages</h3>
              <p>Days past the due date on the “As of” date: Current, 1–30, 31–60, 61–90 and over 90.</p>
            </div>
            <div className="demo-card">
              <h3>What it does not do</h3>
              <p>It does not chase, match payments or explain why an invoice is late. That is the work I do with you.</p>
            </div>
          </div>
          <div className="demo-cta">
            <Link to="contact" className="btn gold">
              Get your aging under control <Arrow />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
