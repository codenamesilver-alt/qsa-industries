// The shared letterhead every generated business document prints. The HTML
// screens and this PDF read the same BusinessDocument, so a value that differs
// between them is a bug in one place rather than a second copy of the truth.
//
// Server-only by construction: the route imports renderDocumentPdf, and nothing
// here touches the browser. Amounts arrive already formatted ("Rs. 1,234.50"),
// so they are printed verbatim rather than re-formatted.
import type { ReactElement } from "react";
import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { COMPANY } from "../lib/company";
import type { BusinessDocument } from "../lib/document-model";

// A4 is 595.28pt wide; 40pt of padding each side leaves 515.28pt for content.
// The table's six fixed columns add up to 515 so the header and body align.
const COLUMN_WIDTHS = {
  index: 24,
  description: 200,
  sku: 78,
  quantity: 42,
  unitPrice: 75,
  amount: 96,
} as const;

const styles = StyleSheet.create({
  page: {
    padding: 40,
    fontFamily: "Helvetica",
    fontSize: 9,
    color: "#15221b",
    backgroundColor: "#ffffff",
  },
  letterhead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 10,
  },
  brand: {
    flexDirection: "row",
    alignItems: "center",
  },
  mark: {
    width: 28,
    height: 28,
    borderRadius: 6,
    backgroundColor: COMPANY.markBackground,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  markText: {
    fontFamily: "Helvetica",
    fontSize: 16,
    fontWeight: "bold",
    color: COMPANY.markColor,
  },
  companyName: {
    fontFamily: "Helvetica",
    fontSize: 13,
    fontWeight: "bold",
  },
  tagline: {
    fontFamily: "Helvetica",
    fontSize: 8.5,
    color: "#4f6254",
    marginTop: 2,
  },
  identity: {
    alignItems: "flex-end",
  },
  title: {
    fontFamily: "Helvetica",
    fontSize: 15,
    fontWeight: "bold",
    color: COMPANY.markColor,
  },
  identityLine: {
    fontFamily: "Helvetica",
    fontSize: 9,
    color: "#4f6254",
    marginTop: 2,
  },
  rule: {
    height: 2,
    backgroundColor: COMPANY.markColor,
    marginBottom: 8,
  },
  contact: {
    fontFamily: "Helvetica",
    fontSize: 8.5,
    color: "#4f6254",
    marginBottom: 16,
  },
  party: {
    marginBottom: 12,
  },
  partyLabel: {
    fontFamily: "Helvetica",
    fontSize: 8,
    color: "#4f6254",
    textTransform: "uppercase",
    letterSpacing: 0.6,
    marginBottom: 3,
  },
  partyName: {
    fontFamily: "Helvetica",
    fontSize: 11,
    fontWeight: "bold",
    marginBottom: 2,
  },
  partyDetail: {
    fontFamily: "Helvetica",
    fontSize: 9,
    color: "#4f6254",
  },
  meta: {
    marginBottom: 14,
  },
  metaRow: {
    flexDirection: "row",
    marginBottom: 2,
  },
  metaLabel: {
    fontFamily: "Helvetica",
    width: 90,
    color: "#4f6254",
  },
  metaValue: {
    fontFamily: "Helvetica",
    flexGrow: 1,
  },
  table: {
    borderTopWidth: 1,
    borderColor: "#d6e1ce",
    marginBottom: 12,
  },
  headerRow: {
    flexDirection: "row",
    backgroundColor: "#f3f6ef",
    borderBottomWidth: 1,
    borderColor: "#d6e1ce",
    paddingVertical: 5,
  },
  row: {
    flexDirection: "row",
    borderBottomWidth: 0.5,
    borderColor: "#e3e8df",
    paddingVertical: 5,
  },
  cell: {
    fontFamily: "Helvetica",
    fontSize: 8.5,
  },
  headerCell: {
    fontFamily: "Helvetica",
    fontSize: 8,
    fontWeight: "bold",
    color: "#4f6254",
  },
  colIndex: {
    width: COLUMN_WIDTHS.index,
  },
  colDescription: {
    width: COLUMN_WIDTHS.description,
  },
  colSku: {
    width: COLUMN_WIDTHS.sku,
  },
  colQuantity: {
    width: COLUMN_WIDTHS.quantity,
    textAlign: "right",
  },
  colUnitPrice: {
    width: COLUMN_WIDTHS.unitPrice,
    textAlign: "right",
  },
  colAmount: {
    width: COLUMN_WIDTHS.amount,
    textAlign: "right",
  },
  emptyCell: {
    fontFamily: "Helvetica",
    fontSize: 8.5,
    color: "#4f6254",
    width: 515,
    paddingVertical: 4,
    textAlign: "center",
  },
  totals: {
    alignSelf: "flex-end",
    width: 220,
    marginBottom: 16,
  },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 2,
  },
  totalLabel: {
    fontFamily: "Helvetica",
    color: "#4f6254",
  },
  totalValue: {
    fontFamily: "Helvetica",
    textAlign: "right",
  },
  grandTotalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderColor: "#d6e1ce",
    marginTop: 3,
    paddingTop: 4,
  },
  grandTotalLabel: {
    fontFamily: "Helvetica",
    fontWeight: "bold",
  },
  grandTotalValue: {
    fontFamily: "Helvetica",
    fontWeight: "bold",
    textAlign: "right",
  },
  notes: {
    marginBottom: 18,
  },
  notesLabel: {
    fontFamily: "Helvetica",
    fontSize: 8,
    fontWeight: "bold",
    color: "#4f6254",
    textTransform: "uppercase",
    letterSpacing: 0.6,
    marginBottom: 3,
  },
  notesText: {
    fontFamily: "Helvetica",
    lineHeight: 1.4,
    color: "#33403a",
  },
  signatures: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 24,
    marginBottom: 24,
  },
  signature: {
    width: 200,
  },
  signatureLine: {
    borderTopWidth: 1,
    borderColor: "#9aa79c",
    marginBottom: 5,
  },
  signatureLabel: {
    fontFamily: "Helvetica",
    fontSize: 8.5,
    color: "#4f6254",
  },
  footer: {
    fontFamily: "Helvetica",
    fontSize: 7.5,
    color: "#7a857c",
    textAlign: "center",
    borderTopWidth: 0.5,
    borderColor: "#d6e1ce",
    paddingTop: 8,
  },
});

// An invoice's lines live on its linked order, so an invoice without one is not
// an empty document: it is a document whose order was not loaded. Saying that
// plainly beats implying the invoice was raised with no items.
function emptyLinesMessage(document: BusinessDocument): string {
  return document.type === "invoice" ? "No linked order lines" : "No line items recorded.";
}

function Table({ document }: { document: BusinessDocument }) {
  return (
    <View style={styles.table}>
      <View style={styles.headerRow}>
        <Text style={[styles.headerCell, styles.colIndex]}>#</Text>
        <Text style={[styles.headerCell, styles.colDescription]}>Description</Text>
        <Text style={[styles.headerCell, styles.colSku]}>SKU</Text>
        <Text style={[styles.headerCell, styles.colQuantity]}>Qty</Text>
        <Text style={[styles.headerCell, styles.colUnitPrice]}>Unit price</Text>
        <Text style={[styles.headerCell, styles.colAmount]}>Amount</Text>
      </View>

      {document.lines.length === 0 ? (
        <View style={styles.row}>
          <Text style={styles.emptyCell}>{emptyLinesMessage(document)}</Text>
        </View>
      ) : (
        document.lines.map((line, index) => (
          <View key={`${line.description}-${index}`} style={styles.row}>
            <Text style={[styles.cell, styles.colIndex]}>{index + 1}</Text>
            <Text style={[styles.cell, styles.colDescription]}>{line.description}</Text>
            <Text style={[styles.cell, styles.colSku]}>{line.sku ?? "—"}</Text>
            <Text style={[styles.cell, styles.colQuantity]}>{line.quantity ?? "—"}</Text>
            <Text style={[styles.cell, styles.colUnitPrice]}>{line.unitPrice ?? "—"}</Text>
            <Text style={[styles.cell, styles.colAmount]}>{line.amount}</Text>
          </View>
        ))
      )}
    </View>
  );
}

export function DocumentPdf({ document }: { document: BusinessDocument }): ReactElement {
  return (
    <Document title={`${document.title} ${document.number}`} author={COMPANY.name} language="en">
      <Page size="A4" style={styles.page}>
        <View style={styles.letterhead}>
          <View style={styles.brand}>
            <View style={styles.mark}>
              <Text style={styles.markText}>Q</Text>
            </View>
            <View>
              <Text style={styles.companyName}>{COMPANY.name}</Text>
              <Text style={styles.tagline}>{COMPANY.tagline}</Text>
            </View>
          </View>
          <View style={styles.identity}>
            <Text style={styles.title}>{document.title}</Text>
            <Text style={styles.identityLine}>No. {document.number}</Text>
            <Text style={styles.identityLine}>Date: {document.date}</Text>
          </View>
        </View>

        <View style={styles.rule} />

        <Text style={styles.contact}>
          GSTIN: {COMPANY.gstin} · {COMPANY.phone} · {COMPANY.email}
        </Text>

        <View style={styles.party}>
          <Text style={styles.partyLabel}>{document.partyLabel}</Text>
          <Text style={styles.partyName}>{document.partyName}</Text>
          {document.partyDetail ? <Text style={styles.partyDetail}>{document.partyDetail}</Text> : null}
        </View>

        <View style={styles.meta}>
          {document.meta.map((entry, index) => (
            <View key={`${entry.label}-${index}`} style={styles.metaRow}>
              <Text style={styles.metaLabel}>{entry.label}</Text>
              <Text style={styles.metaValue}>{entry.value}</Text>
            </View>
          ))}
        </View>

        <Table document={document} />

        <View style={styles.totals}>
          {document.taxable ? (
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Taxable</Text>
              <Text style={styles.totalValue}>{document.taxable}</Text>
            </View>
          ) : null}
          {document.gst ? (
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>GST</Text>
              <Text style={styles.totalValue}>{document.gst}</Text>
            </View>
          ) : null}
          <View style={styles.grandTotalRow}>
            <Text style={styles.grandTotalLabel}>Total</Text>
            <Text style={styles.grandTotalValue}>{document.total}</Text>
          </View>
        </View>

        {document.notes ? (
          <View style={styles.notes}>
            <Text style={styles.notesLabel}>Notes</Text>
            <Text style={styles.notesText}>{document.notes}</Text>
          </View>
        ) : null}

        <View style={styles.signatures}>
          <View style={styles.signature}>
            <View style={styles.signatureLine} />
            <Text style={styles.signatureLabel}>Prepared by</Text>
          </View>
          <View style={styles.signature}>
            <View style={styles.signatureLine} />
            <Text style={styles.signatureLabel}>Authorized signature</Text>
          </View>
        </View>

        <Text style={styles.footer}>
          This is a computer-generated document. QSA Industries · Poultry feed manufacturing ERP.
        </Text>
      </Page>
    </Document>
  );
}

export async function renderDocumentPdf(document: BusinessDocument): Promise<Buffer> {
  return renderToBuffer(<DocumentPdf document={document} />);
}
