// byGroups Excel: the Reimbursement report as on screen in the "by groups" view —
// division band -> division head -> group band (with subtotal) -> people.
// Every person row also has its group + division in their own columns, so the
// Excel filter / Ctrl+F finds anyone quickly.
const BRAND = 'FF0C3557', HEAD = 'FF13608F', BLOCK = 'FF1E3A68', GROUP = 'FFE8EEF7', HEADROW = 'FFFFFBEB', LINE = 'FFD5DCE6', EDIT = 'FFB45309'

export async function exportReimbGroupsXlsx({ title, subtitle, fileName, blocks, T, fmtDate }) {
  const mod = await import('exceljs')
  const ExcelJS = mod.default || mod
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Global CBS'
  wb.created = new Date()
  const ws = wb.addWorksheet(String(title).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31), {
    views: [{ state: 'frozen', ySplit: 4 }],
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 },
  })
  const headers = [T.employee, T.group, T.division, T.regions, T.days, T.period, T.calculated, T.toPay, T.note]
  const widths = [28, 18, 22, 34, 8, 25, 14, 14, 34]
  const cols = headers.length
  const MONEY = '#,##0.00 "₾"'
  widths.forEach((w, i) => { ws.getColumn(i + 1).width = w })

  ws.mergeCells(1, 1, 1, cols)
  Object.assign(ws.getCell(1, 1), {
    value: title,
    font: { name: 'Calibri', size: 16, bold: true, color: { argb: 'FFFFFFFF' } },
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: BRAND } },
    alignment: { vertical: 'middle', horizontal: 'left', indent: 1 },
  })
  ws.getRow(1).height = 34
  ws.mergeCells(2, 1, 2, cols)
  Object.assign(ws.getCell(2, 1), {
    value: subtitle,
    font: { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF475569' } },
    alignment: { vertical: 'middle', horizontal: 'left', indent: 1 },
  })
  const hr = ws.getRow(4)
  headers.forEach((h, i) => {
    Object.assign(hr.getCell(i + 1), {
      value: h,
      font: { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } },
      fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: HEAD } },
      alignment: { vertical: 'middle', horizontal: i >= 4 && i <= 7 ? 'center' : 'left', wrapText: true },
    })
  })
  hr.height = 30

  let rowNo = 5
  const band = (text, count, total, fill, color, size) => {
    const r = ws.getRow(rowNo++)
    ws.mergeCells(r.number, 1, r.number, 7)
    const c = r.getCell(1)
    c.value = `${text}  ·  ${count} ${T.people}`
    r.getCell(8).value = total
    r.getCell(8).numFmt = MONEY
    for (let i = 1; i <= cols; i++) {
      const x = r.getCell(i)
      x.font = { name: 'Calibri', size, bold: true, color: { argb: color } }
      x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fill } }
      x.alignment = { vertical: 'middle', horizontal: i === 8 ? 'right' : 'left', indent: i === 1 ? 1 : 0 }
    }
    r.height = 24
  }
  const person = (p, groupName, divisionName, isHead) => {
    const r = ws.getRow(rowNo++)
    const edited = !!p.edit
    const vals = [
      p.employeeName, groupName, divisionName, [...(p.regions || [])].join(', '), p.days,
      `${fmtDate(p.first)} – ${fmtDate(p.last)}`,
      edited ? p.calcAmount : null, p.amount, edited ? `✎ ${p.edit.note || T.edited}` : '',
    ]
    vals.forEach((v, i) => {
      const c = r.getCell(i + 1)
      c.value = v
      if (i === 6 || i === 7) c.numFmt = MONEY
      c.font = {
        name: 'Calibri', size: 10.5,
        bold: i === 0 || i === 7,
        strike: i === 6 && edited,
        color: { argb: i === 7 && edited ? EDIT : i === 6 || i === 8 ? 'FF64748B' : 'FF1E293B' },
      }
      c.alignment = { vertical: 'top', horizontal: i >= 4 && i <= 7 ? 'right' : 'left', wrapText: i === 3 || i === 8 }
      c.border = { bottom: { style: 'hair', color: { argb: LINE } } }
      if (isHead) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: HEADROW } }
    })
  }

  let grand = 0, people = 0
  for (const b of blocks) {
    band(b.title, b.count, b.total, BLOCK, 'FFFFFFFF', 13)
    b.heads.forEach((p) => person(p, T.head, b.title, true))
    for (const g of b.groups) {
      band(g.name, g.rows.length, g.total, GROUP, BLOCK, 11)
      g.rows.forEach((p) => person(p, g.name, b.title, false))
    }
    grand += b.total
    people += b.count
    rowNo++ // empty line between divisions
  }
  const tr = ws.getRow(rowNo)
  ws.mergeCells(tr.number, 1, tr.number, 7)
  tr.getCell(1).value = `${T.total}  ·  ${people} ${T.people}`
  tr.getCell(8).value = Math.round(grand * 100) / 100
  tr.getCell(8).numFmt = MONEY
  for (let i = 1; i <= cols; i++) {
    const c = tr.getCell(i)
    c.font = { name: 'Calibri', size: 12, bold: true, color: { argb: BRAND } }
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GROUP } }
    c.border = { top: { style: 'medium', color: { argb: BRAND } } }
    c.alignment = { vertical: 'middle', horizontal: i === 8 ? 'right' : 'left', indent: i === 1 ? 1 : 0 }
  }
  tr.height = 26
  ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: rowNo, column: cols } }

  const buf = await wb.xlsx.writeBuffer()
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
  a.download = `${fileName}.xlsx`
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 4000)
}
