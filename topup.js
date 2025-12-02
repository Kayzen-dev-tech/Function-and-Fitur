/*
@namebot My Istri
@author Kayzen Izumi
@describe Module Topup via Topupku.com and don't delete wm
*/

const crypto = require('crypto')
const axios = require('axios')

// Konfigurasi API sesuai dokumentasi
const API_CONFIG = {
    baseUrl: 'https://topupku.com', // Base URL API
    api_id: '93570af47922',         // Bisa ambil dari config.js
    api_key: '9a33aed33331d7f0a8f351606cf2a73ab72f2a4d' // Bisa ambil dari config.js
}

// Fungsi membuat signature md5(api_id + api_key)
function generateSignature() {
    return crypto.createHash('md5')
        .update(API_CONFIG.api_id + API_CONFIG.api_key)
        .digest('hex')
}

// Helper untuk format rupiah
const toRupiah = (number) => {
    return 'Rp ' + parseInt(number).toLocaleString('id-ID')
}

async function topup(conn, from, sender, command, args, db) {
    const signature = generateSignature()
    const dbData = await db.read()
    const user = dbData.users[sender]

    switch(command) {
        case 'kategori':
            try {
                await conn.sendMessage(from, { text: '⏳ Sedang memuat kategori game...' })
                
                const response = await axios.post(`${API_CONFIG.baseUrl}/api/kategori`, {
                    api_id: API_CONFIG.api_id,
                    api_key: API_CONFIG.api_key,
                    signature: signature
                })

                // Cek respon API (Docs: Array of objects)
                if (Array.isArray(response.data) && response.data.length > 0) {
                    let text = '🎮 *DAFTAR KATEGORI GAME* 🎮\n\n'
                    // Menampilkan 10 kategori pertama saja agar tidak spam
                    response.data.slice(0, 15).forEach(item => {
                        if(item.status) {
                            text += `• ${item.data.nama} (${item.data.brand})\n`
                            text += `  Kode: ${item.data.slug}\n`
                        }
                    })
                    text += `\n_Menampilkan 15 kategori teratas._`
                    await conn.sendMessage(from, { text: text })
                } else {
                    await conn.sendMessage(from, { text: '❌ Tidak ada kategori ditemukan.' })
                }
            } catch (error) {
                console.error(error)
                await conn.sendMessage(from, { text: '❌ Terjadi kesalahan saat mengambil data kategori.' })
            }
            break

        case 'store':
            try {
                // Menggunakan filter jika ada args, contoh: .store mobile legends
                const filter = args.join(' ')
                
                await conn.sendMessage(from, { text: `⏳ Sedang memuat layanan${filter ? ' untuk: ' + filter : ''}...` })

                const payload = {
                    api_id: API_CONFIG.api_id,
                    api_key: API_CONFIG.api_key,
                    signature: signature
                }

                // Tambahkan filter jika user mengetik nama game
                if (filter) {
                    payload.filter_value = filter
                }

                const response = await axios.post(`${API_CONFIG.baseUrl}/api/service`, payload)

                if (Array.isArray(response.data) && response.data.length > 0) {
                    let text = '🏪 *DAFTAR LAYANAN* 🏪\n'
                    text += `Saldo Anda: ${toRupiah(user.balance)}\n\n`
                    
                    // Filter manual jika API tidak memfilter dengan ketat atau untuk membatasi tampilan
                    let services = response.data
                    
                    if (services.length === 0) {
                        return await conn.sendMessage(from, { text: '❌ Layanan tidak ditemukan.' })
                    }

                    // Batasi tampilan maksimal 10 layanan agar tidak spam
                    services.slice(0, 10).forEach(item => {
                        if(item.status === 'aktif') {
                            // Margin keuntungan bot (contoh: +500 rupiah)
                            const hargaJual = parseInt(item.data.harga.basic) + 500 
                            
                            text += `🆔 ID: *${item.data.id}*\n`
                            text += `🎮 Game: ${item.data.game}\n`
                            text += `📦 Item: ${item.data.nama_layanan}\n`
                            text += `💰 Harga: ${toRupiah(hargaJual)}\n`
                            text += `────────────────\n`
                        }
                    })

                    text += `\n🛒 Cara Order:\nKetik *${args[0] ? '.order' : 'order'} <id_layanan> <id_game> <server_game>*\n`
                    text += `Contoh: .order 1 12345678 2004`
                    
                    await conn.sendMessage(from, { text: text })
                } else {
                    await conn.sendMessage(from, { text: '❌ Layanan tidak ditemukan atau sedang gangguan.' })
                }
            } catch (error) {
                console.error(error)
                await conn.sendMessage(from, { text: '❌ Gagal mengambil data layanan.' })
            }
            break

        case 'order':
            if (args.length < 2) {
                return await conn.sendMessage(from, { 
                    text: `❌ Format Salah!\n\nPenggunaan:\n${command} <id_layanan> <target_id> <server_id>\n\nContoh:\n${command} 1 12345678 (Untuk FF/Game tanpa server)\n${command} 435 12345678 2201 (Untuk ML/Game pakai server)` 
                })
            }

            const serviceId = args[0]
            const targetId = args[1]
            const serverId = args[2] || '' // Opsional

            try {
                // 1. Cek Harga Dulu (Pre-check)
                const checkPrice = await axios.post(`${API_CONFIG.baseUrl}/api/service`, {
                    api_id: API_CONFIG.api_id,
                    api_key: API_CONFIG.api_key,
                    signature: signature
                })

                // Cari layanan berdasarkan ID
                const serviceData = checkPrice.data.find(item => item.data.id === serviceId)

                if (!serviceData) {
                    return await conn.sendMessage(from, { text: '❌ ID Layanan tidak ditemukan!' })
                }

                if (serviceData.status !== 'aktif') {
                    return await conn.sendMessage(from, { text: '❌ Layanan sedang gangguan/tidak aktif.' })
                }

                // Hitung harga (Harga Modal + Margin 500)
                const hargaModal = parseInt(serviceData.data.harga.basic)
                const hargaJual = hargaModal + 500

                // 2. Cek Saldo User
                if (user.balance < hargaJual) {
                    return await conn.sendMessage(from, { 
                        text: `❌ Saldo tidak cukup!\n\n💰 Harga: ${toRupiah(hargaJual)}\n💳 Saldo Anda: ${toRupiah(user.balance)}\n\nSilahkan deposit atau main game untuk tambah saldo.` 
                    })
                }

                await conn.sendMessage(from, { text: '⏳ Sedang memproses pesanan...' })

                // 3. Eksekusi Order ke API
                // Endpoint order tidak ada di snippet dokumentasi, tapi biasanya polanya sama
                // Asumsi endpoint adalah /api/order berdasarkan logika bot
                const orderPayload = {
                    api_id: API_CONFIG.api_id,
                    api_key: API_CONFIG.api_key,
                    service: serviceId, // Parameter service sesuai id
                    target: targetId,   // ID Player
                    signature: signature
                }
                
                // Jika ada server ID (seperti ML), gabungkan atau kirim sesuai spec API
                // Biasanya format target id server adalah: IDZone atau IDServer
                if (serverId) {
                    orderPayload.target = `${targetId}${serverId}` 
                    // Note: Sesuaikan format penggabungan ID dan Server sesuai spesifik dokumentasi order Topupku
                    // Jika dokumentasi order butuh field terpisah, sesuaikan di sini.
                }

                const response = await axios.post(`${API_CONFIG.baseUrl}/api/order`, orderPayload)

                // Cek respon sukses (Sesuaikan dengan response asli API saat order sukses)
                if (response.data.status === true || response.data.status === 'success') {
                    // 4. Potong Saldo User
                    user.balance -= hargaJual
                    await db.write()

                    const resData = response.data.data
                    let successText = `✅ *ORDER BERHASIL DIPROSES*\n\n`
                    successText += `📦 Item: ${serviceData.data.nama_layanan}\n`
                    successText += `🎯 Target: ${targetId} ${serverId ? '('+serverId+')' : ''}\n`
                    successText += `💸 Harga: ${toRupiah(hargaJual)}\n`
                    successText += `💳 Sisa Saldo: ${toRupiah(user.balance)}\n`
                    successText += `🆔 Trx ID: ${resData.id || resData.trx_id}\n`
                    successText += `📊 Status: ${resData.status}\n\n`
                    successText += `_Pesanan akan masuk dalam beberapa detik._`

                    await conn.sendMessage(from, { text: successText })
                } else {
                    await conn.sendMessage(from, { text: `❌ Order Gagal: ${response.data.msg || 'Unknown Error'}` })
                }

            } catch (error) {
                console.error(error)
                await conn.sendMessage(from, { text: '❌ Terjadi kesalahan sistem saat order.' })
            }
            break
            
        case 'status':
            // Fitur cek status transaksi
            if (!args[0]) return await conn.sendMessage(from, { text: '❌ Masukkan ID Transaksi/Trx ID.' })
            
            try {
                const response = await axios.post(`${API_CONFIG.baseUrl}/api/status`, {
                    api_id: API_CONFIG.api_id,
                    api_key: API_CONFIG.api_key,
                    order_id: args[0], // Sesuaikan parameter dokumentasi status
                    signature: signature
                })
                
                if (response.data) {
                    let statusText = `📊 *STATUS TRANSAKSI*\n\n`
                    statusText += `🆔 Trx ID: ${args[0]}\n`
                    statusText += `📦 Status: ${response.data.data.status || 'Pending'}\n`
                    statusText += `📝 SN/Ket: ${response.data.data.sn || '-'}`
                    
                    await conn.sendMessage(from, { text: statusText })
                }
            } catch (error) {
                await conn.sendMessage(from, { text: '❌ Gagal mengecek status.' })
            }
            break
    }
}

module.exports = topup
