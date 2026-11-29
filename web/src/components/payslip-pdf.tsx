// Server-only salary-slip PDF. The snapshot is the same one the generate API
// persists, so every figure and identifier on the slip comes from that single
// source rather than from a second copy of the payroll arithmetic.
import type { ReactElement } from "react";
import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { COMPANY } from "../lib/company";
import type { ComponentRow, PayslipSnapshot } from "../lib/payslip";

// A4 is 595.28pt wide; 40pt of padding each side leaves room for the tables.
// Only the built-in Helvetica family is used: no custom font registration, so
// the route can render on demand without shipping font files.
const styles = StyleSheet.create({
  page: {
    padding: 40,
    fontFamily: "Helvetica",
    fontSize: 8,
    color: "#15221b",
    backgroundColor: "#ffffff",
  },
  centered: { alignItems: "center", marginBottom: 6 },
  brand: { fontFamily: "Helvetica", fontSize: 16, fontWeight: "bold", letterSpacing: 1.2 },
  tagline: { fontFamily: "Helvetica", fontSize: 8, color: "#4f6254", marginTop: 1 },
  registration: { fontFamily: "Helvetica", fontSize: 7.5, color: "#4f6254", marginTop: 2 },
  documentTitle: {
    fontFamily: "Helvetica",
    fontSize: 9,
    fontWeight: "bold",
    marginTop: 4,
    textDecoration: "underline",
  },
  metaRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 5 },
  meta: { fontFamily: "Helvetica", fontSize: 7.5 },
  columns: { flexDirection: "row", marginBottom: 5 },
  column: { width: "50%", paddingRight: 8 },
  section: { marginBottom: 5 },
  sectionTitle: {
    fontFamily: "Helvetica",
    fontSize: 8.5,
    fontWeight: "bold",
    marginBottom: 2,
    backgroundColor: "#eef2ee",
    padding: 2,
  },
  detail: { fontFamily: "Helvetica", fontSize: 7.5, marginBottom: 0 },
  label: { fontFamily: "Helvetica", color: "#4f6254" },
  tableRow: { flexDirection: "row", paddingVertical: 1.5, borderBottomWidth: 0.5, borderBottomColor: "#cbd5cc" },
  tableHead: { fontFamily: "Helvetica", fontWeight: "bold", backgroundColor: "#eef2ee" },
  description: { flexGrow: 1 },
  amount: { width: 110, textAlign: "right" },
  totalRow: { flexDirection: "row", paddingTop: 2, fontFamily: "Helvetica", fontWeight: "bold" },
  note: { fontFamily: "Helvetica", fontSize: 7, color: "#4f6254", marginTop: 2 },
  attendanceRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 1 },
  netBanner: {
    flexDirection: "row",
    justifyContent: "space-between",
    padding: 6,
    marginTop: 2,
    marginBottom: 6,
    backgroundColor: "#e3ece4",
  },
  netLabel: { fontFamily: "Helvetica", fontSize: 8.5, fontWeight: "bold" },
  netAmount: { fontFamily: "Helvetica", fontSize: 10, fontWeight: "bold" },
  netWords: { fontFamily: "Helvetica", fontSize: 7.5, marginTop: 2 },
  footer: { marginTop: 6 },
  footerRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 3 },
  footerText: { fontFamily: "Helvetica", fontSize: 7.5 },
  disclaimer: { fontFamily: "Helvetica", fontSize: 7, color: "#4f6254", marginTop: 3 },
});

const DASH = "—";

function money(amount: number): string {
  return `Rs. ${amount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function value(text: string): string {
  return text.trim() || DASH;
}

function Detail({ label, text }: { label: string; text: string }) {
  return (
    <Text style={styles.detail}>
      <Text style={styles.label}>{label}: </Text>
      {value(text)}
    </Text>
  );
}

function AmountTable({
  title,
  rows,
  total,
}: {
  title: string;
  rows: ComponentRow[];
  total: number;
}) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={[styles.tableRow, styles.tableHead]}>
        <Text style={styles.description}>Particulars</Text>
        <Text style={styles.amount}>Amount</Text>
      </View>
      {rows.map((row, index) => (
        <View style={styles.tableRow} key={`${title}-${index}-${row.label}`}>
          <Text style={styles.description}>{value(row.label)}</Text>
          <Text style={styles.amount}>{money(row.amount)}</Text>
        </View>
      ))}
      <View style={styles.totalRow}>
        <Text style={styles.description}>Total {title.toLowerCase()}</Text>
        <Text style={styles.amount}>{money(total)}</Text>
      </View>
    </View>
  );
}

export function PayslipPdf({ slip }: { slip: PayslipSnapshot }): ReactElement {
  const { employee, employer, attendance, totals } = slip;

  return (
    <Document title={`Salary slip ${slip.slipNumber}`} author={employer.name}>
      <Page size="A4" style={styles.page}>
        <View style={styles.centered}>
          <Text style={styles.brand}>{COMPANY.name.toUpperCase()}</Text>
          <Text style={styles.tagline}>{value(employer.tagline)}</Text>
          <Text style={styles.registration}>GSTIN: {COMPANY.gstin} | PAN: {value(employer.pan)}</Text>
          <Text style={styles.documentTitle}>SALARY SLIP</Text>
        </View>

        <View style={styles.metaRow}>
          <Text style={styles.meta}>Slip no: {value(slip.slipNumber)}</Text>
          <Text style={styles.meta}>Period: {value(slip.period)}</Text>
          <Text style={styles.meta}>Pay date: {value(slip.payDate)}</Text>
        </View>

        <View style={styles.columns}>
          <View style={styles.column}>
            <Text style={styles.sectionTitle}>Employee details</Text>
            <Detail label="Name" text={employee.name} />
            <Detail label="Employee ID" text={employee.id} />
            <Detail label="Department" text={employee.department} />
            <Detail label="Designation" text={employee.designation} />
            <Detail label="Employment type" text={employee.employmentType} />
            <Detail label="Joining date" text={employee.joiningDate} />
            <Detail label="Address" text={employee.address} />
          </View>
          <View style={styles.column}>
            <Text style={styles.sectionTitle}>Employer details</Text>
            <Detail label="Name" text={employer.name} />
            <Detail label="GSTIN" text={employer.gstin} />
            <Detail label="PAN" text={employer.pan} />
            <Detail label="TAN" text={employer.tan} />
            <Detail label="Address" text={employer.address} />
            <Detail label="Phone" text={employer.phone} />
            <Detail label="Email" text={employer.email} />
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Statutory identifiers</Text>
          <View style={styles.attendanceRow}>
            <Text style={styles.detail}>Employee PAN: {value(employee.pan)}</Text>
            <Text style={styles.detail}>Aadhaar: {value(employee.aadhaarMasked)}</Text>
            <Text style={styles.detail}>UAN: {value(employee.uan)}</Text>
          </View>
          <View style={styles.attendanceRow}>
            <Text style={styles.detail}>PF number: {value(employee.pfNumber)}</Text>
            <Text style={styles.detail}>ESI number: {value(employee.esiNumber)}</Text>
            <Text style={styles.detail}>Employer PF code: {value(employer.pfCode)}</Text>
            <Text style={styles.detail}>Employer ESI code: {value(employer.esiCode)}</Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Bank details</Text>
          <Detail label="Bank name" text={employee.bankName} />
          <Detail label="Account" text={employee.bankAccountMasked} />
          <Detail label="IFSC" text={employee.ifsc} />
        </View>

        <AmountTable title="Earnings" rows={slip.earnings} total={totals.gross} />
        <AmountTable title="Deductions" rows={slip.deductions} total={totals.deductions} />

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Employer contributions (informational)</Text>
          {slip.employerContributions.map((row, index) => (
            <View style={styles.tableRow} key={`employer-${index}-${row.label}`}>
              <Text style={styles.description}>{value(row.label)}</Text>
              <Text style={styles.amount}>{money(row.amount)}</Text>
            </View>
          ))}
          <Text style={styles.note}>Employer contributions are not deducted from net pay.</Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Attendance</Text>
          <View style={styles.attendanceRow}>
            <Text style={styles.detail}>Working days: {attendance.workingDays}</Text>
            <Text style={styles.detail}>Paid days: {attendance.paidDays}</Text>
            <Text style={styles.detail}>Paid leave: {attendance.paidLeave}</Text>
            <Text style={styles.detail}>LWP: {attendance.lwp}</Text>
          </View>
        </View>

        <View style={styles.netBanner}>
          <View>
            <Text style={styles.netLabel}>NET PAY</Text>
            <Text style={styles.netWords}>{value(totals.netInWords)}</Text>
          </View>
          <Text style={styles.netAmount}>{money(totals.net)}</Text>
        </View>

        <View style={styles.footer}>
          <View style={styles.footerRow}>
            <Text style={styles.footerText}>Place: {value(slip.place)}</Text>
            <Text style={styles.footerText}>Date: {value(slip.payDate)}</Text>
            <Text style={styles.footerText}>For {employer.name}</Text>
          </View>
          <View style={styles.footerRow}>
            <Text style={styles.footerText}>Signature: ______________________</Text>
            <Text style={styles.footerText}>{value(slip.signatory)}</Text>
          </View>
          <Text style={styles.disclaimer}>This is a computer-generated statement.</Text>
          <Text style={styles.disclaimer}>Statement format version {slip.version}</Text>
        </View>
      </Page>
    </Document>
  );
}

export async function renderPayslipPdf(slip: PayslipSnapshot): Promise<Buffer> {
  return renderToBuffer(<PayslipPdf slip={slip} />);
}
