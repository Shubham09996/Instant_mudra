import fs from 'fs';

const filePath = 'd:/friendly_salary/friendly_salary_manager/frontend/src/components/common/DashboardDrilldownModal.tsx';
let content = fs.readFileSync(filePath, 'utf8');

// Replace table columns 8 & 9
const oldColumnsBlock = `                      {/* 8. FCU Staff */}
                      <td style={{ whiteSpace: "nowrap", verticalAlign: "middle" }}>
                        {item.fcuStaffName && !item.fcuStaffName.toLowerCase().includes("pending") && item.fcuStaffName !== "Unassigned" ? (
                          <span
                            style={{
                              fontSize: "0.74rem",
                              fontWeight: 700,
                              color: "#0F766E",
                              background: "#F0FDFA",
                              border: "1px solid #99F6E4",
                              padding: "3px 8px",
                              borderRadius: 6,
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 5,
                              whiteSpace: "nowrap",
                            }}
                            title={\`FCU Verification Officer: \${item.fcuStaffName} \${item.fcuStatus ? \`[Status: \${item.fcuStatus}]\` : ""}\`}
                          >
                            <span>🛡️</span>
                            <strong>{item.fcuStaffName}</strong>
                            {item.fcuStatus && item.fcuStatus !== "PENDING" && (
                              <span
                                style={{
                                  background: "#CCFBF1",
                                  color: "#115E59",
                                  padding: "1px 4px",
                                  borderRadius: 4,
                                  fontSize: "0.62rem",
                                  fontWeight: 800,
                                }}
                              >
                                {item.fcuStatus}
                              </span>
                            )}
                          </span>
                        ) : (
                          <span style={{ fontSize: "0.72rem", color: "#94A3B8", display: "inline-flex", alignItems: "center", gap: 3 }}>
                            <span>⏳</span> Pending FCU
                          </span>
                        )}
                      </td>

                      {/* 9. Credit Staff */}
                      <td style={{ whiteSpace: "nowrap", verticalAlign: "middle" }}>
                        {item.creditStaffName && !item.creditStaffName.toLowerCase().includes("pending") && item.creditStaffName !== "Unassigned" ? (
                          <span
                            style={{
                              fontSize: "0.74rem",
                              fontWeight: 700,
                              color: "#7E22CE",
                              background: "#FAF5FF",
                              border: "1px solid #E9D5FF",
                              padding: "3px 8px",
                              borderRadius: 6,
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 5,
                              whiteSpace: "nowrap",
                            }}
                            title={\`Credit Underwriter: \${item.creditStaffName} \${item.creditStatus ? \`[Status: \${item.creditStatus}]\` : ""}\`}
                          >
                            <span>💳</span>
                            <strong>{item.creditStaffName}</strong>
                            {item.creditStatus && item.creditStatus !== "PENDING" && (
                              <span
                                style={{
                                  background: "#F3E8FF",
                                  color: "#6B21A8",
                                  padding: "1px 4px",
                                  borderRadius: 4,
                                  fontSize: "0.62rem",
                                  fontWeight: 800,
                                }}
                              >
                                {item.creditStatus}
                              </span>
                            )}
                          </span>
                        ) : (
                          <span style={{ fontSize: "0.72rem", color: "#94A3B8", display: "inline-flex", alignItems: "center", gap: 3 }}>
                            <span>⏳</span> Pending Credit
                          </span>
                        )}
                      </td>`;

const newColumnsBlock = `                      {/* 8. Credit Staff Column */}
                      <td style={{ whiteSpace: "nowrap", verticalAlign: "middle" }}>
                        {(() => {
                          const cr = item.creditStaff || item.fcuStaff || (item.creditStaffName ? { name: item.creditStaffName, status: item.creditStatus } : (item.fcuStaffName ? { name: item.fcuStaffName, status: item.fcuStatus } : null));
                          if (cr && cr.name && !String(cr.name).toLowerCase().includes("pending") && cr.name !== "Unassigned") {
                            return (
                              <span
                                style={{
                                  fontSize: "0.74rem",
                                  fontWeight: 700,
                                  color: "#0F766E",
                                  background: "#F0FDFA",
                                  border: "1px solid #99F6E4",
                                  padding: "3px 8px",
                                  borderRadius: 6,
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 5,
                                  whiteSpace: "nowrap",
                                }}
                                title={\`Credit Underwriter: \${cr.name} \${cr.status ? \`[Status: \${cr.status}]\` : ""}\`}
                              >
                                <span>🛡️</span>
                                <strong>{cr.name}</strong>
                                {cr.status && (
                                  <span
                                    style={{
                                      background: "#CCFBF1",
                                      color: "#115E59",
                                      padding: "1px 4px",
                                      borderRadius: 4,
                                      fontSize: "0.62rem",
                                      fontWeight: 800,
                                    }}
                                  >
                                    {cr.status}
                                  </span>
                                )}
                              </span>
                            );
                          }
                          return (
                            <span style={{ fontSize: "0.72rem", color: "#94A3B8", display: "inline-flex", alignItems: "center", gap: 3 }}>
                              <span>⏳</span> Pending Credit
                            </span>
                          );
                        })()}
                      </td>

                      {/* 9. Sanction Staff Column */}
                      <td style={{ whiteSpace: "nowrap", verticalAlign: "middle" }}>
                        {(() => {
                          const sn = item.sanctionStaff || (item.sanctionStaffName ? { name: item.sanctionStaffName, status: item.sanctionStatus } : (item.creditStaff ? item.creditStaff : null));
                          if (sn && sn.name && !String(sn.name).toLowerCase().includes("pending") && sn.name !== "Unassigned") {
                            return (
                              <span
                                style={{
                                  fontSize: "0.74rem",
                                  fontWeight: 700,
                                  color: "#042F2E",
                                  background: "#ECFDF5",
                                  border: "1px solid #A7F3D0",
                                  padding: "3px 8px",
                                  borderRadius: 6,
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 5,
                                  whiteSpace: "nowrap",
                                }}
                                title={\`Sanction Officer: \${sn.name} \${sn.status ? \`[Status: \${sn.status}]\` : ""}\`}
                              >
                                <span>🏦</span>
                                <strong>{sn.name}</strong>
                                {sn.status && (
                                  <span
                                    style={{
                                      background: "#D1FAE5",
                                      color: "#065F46",
                                      padding: "1px 4px",
                                      borderRadius: 4,
                                      fontSize: "0.62rem",
                                      fontWeight: 800,
                                    }}
                                  >
                                    {sn.status}
                                  </span>
                                )}
                              </span>
                            );
                          }
                          return (
                            <span style={{ fontSize: "0.72rem", color: "#94A3B8", display: "inline-flex", alignItems: "center", gap: 3 }}>
                              <span>⏳</span> Pending Sanction
                            </span>
                          );
                        })()}
                      </td>`;

if (content.includes(oldColumnsBlock)) {
  content = content.replace(oldColumnsBlock, newColumnsBlock);
  fs.writeFileSync(filePath, content, 'utf8');
  console.log('Successfully updated DashboardDrilldownModal.tsx in manager frontend');
} else {
  console.log('oldColumnsBlock not found in manager DashboardDrilldownModal.tsx');
}

