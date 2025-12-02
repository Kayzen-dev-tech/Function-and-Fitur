/*
@namebot My Istri
@author Kayzen Izumi
@module Topup
@describe Jangan hapus wm, hargai creator, trims
*/

const crypto = require('crypto')
const axios = require('axios')
const config = require('../config')

// Konfigurasi API
const API_CONFIG = {
    baseUrl: 'https://topupku.com',
    api_id: config.api_id,
    api_key: config.api_key
}

// Helper Signature MD5
const createSignature = (data) => {
    return crypto.createHash('md5').update(data).digest('hex')
}

const toRupiah = (number) => 'Rp ' + parseInt(number).toLocaleString('id-ID')

async function topup(conn, from, sender, command, args, db) {
    const dbData = await db.read()
    const user = dbData.users[sender]
    const signature = createSignature(API_CONFIG.api_id + API_CONFIG.api_key)

    switch(command) {
        // === 1. LIST KATEGORI GAME ===
        case 'kategori':
            try {
                await conn.sendMessage(from, { text: '⏳ Mengambil daftar game...' })
                const res = await axios.post(`${API_CONFIG.baseUrl}/api/kategori`, {
                    api_id: API_CONFIG.api_id,
                    api_key: API_CONFIG.api_key,
                    signature: signature
                })

                // FIX: Cek apakah respon array atau object wrapper
                let dataGame = res.data;
                if (dataGame.data && Array.isArray(dataGame.data)) dataGame = dataGame.data;

                if (Array.isArray(dataGame) && dataGame.length > 0) {
                    let txt = `🎮 *DAFTAR GAME TOPUPKU* 🎮\n\n`
                    dataGame.sort((a, b) => a.nama.localeCompare(b.nama)).forEach(i => {
                        if (i.status) {
                            txt += `• ${i.nama}\n  Kode: *${i.slug}* | Cek ID: ${i.validasi_status ? 'Ya' : 'Tidak'}\n`
                        }
                    })
                    txt += `\nKetik *.store <kode>* untuk melihat layanan.`
                    await conn.sendMessage(from, { text: txt })
                } else {
                    console.log('Debug Kategori:', res.data)
                    await conn.sendMessage(from, { text: '❌ Data kategori kosong atau struktur API berubah.' })
                }
            } catch (e) {
                console.error(e)
                await conn.sendMessage(from, { text: '❌ Gagal mengambil data kategori.' })
            }
            break

        // === 2. LIST LAYANAN (STORE) ===
        case 'store':
        case 'layanan':
            if (!args[0]) return conn.sendMessage(from, { text: `❌ Masukkan kode game!\nContoh: ${config.prefix}store mobile-legends` })
            
            try {
                await conn.sendMessage(from, { text: `⏳ Mengambil data layanan ${args[0]}...` })
                
                const res = await axios.post(`${API_CONFIG.baseUrl}/api/service`, {
                    api_id: API_CONFIG.api_id,
                    api_key: API_CONFIG.api_key,
                    signature: signature,
                    filter_value: args.join(" ") 
                })

                // === FIX UTAMA DI SINI ===
                // Mencegah error "filter is not a function"
                let rawData = res.data;
                
                // Jika API membungkus data dalam object { data: [...] }
                if (!Array.isArray(rawData) && rawData.data && Array.isArray(rawData.data)) {
                    rawData = rawData.data;
                }

                // Jika masih bukan array (berarti error dari API)
                if (!Array.isArray(rawData)) {
                    console.log(`[DEBUG STORE] Response bukan array:`, rawData)
                    return conn.sendMessage(from, { text: '❌ Layanan tidak ditemukan atau Kode Game salah.' })
                }

                const services = rawData.filter(i => i.status === 'aktif')
                
                if (services.length > 0) {
                    let txt = `🛍️ *LIST LAYANAN ${args[0].toUpperCase()}*\n`
                    txt += `Saldo Kamu: ${toRupiah(user.balance)}\n\n`
                    
                    services.forEach(i => {
                        // Margin Profit Rp 500
                        const price = parseInt(i.harga.basic) + 500 // Perhatikan struktur data i.harga (kadang i.data.harga tergantung API)
                        // Note: Cek struktur object API, kadang i.harga, kadang i.data.harga
                        // Kita gunakan safety check property
                        const namaLayanan = i.nama_layanan || i.name
                        const idLayanan = i.id || i.service_id
                        
                        txt += `🆔 ID: *${idLayanan}*\n📦 ${namaLayanan}\n💰 Harga: ${toRupiah(price)}\n────────────────\n`
                    })
                    txt += `\nCara Order:\n${config.prefix}order <id_layanan> <id_game> <server_game>`
                    await conn.sendMessage(from, { text: txt })
                } else {
                    await conn.sendMessage(from, { text: '❌ Layanan tidak ditemukan atau sedang gangguan.' })
                }
            } catch (e) {
                console.error(e)
                await conn.sendMessage(from, { text: '❌ Gagal mengambil layanan (Cek Console).' })
            }
            break

        // === 3. CEK NICKNAME (VALIDASI ID) ===
        case 'ceknick':
        case 'checkid':
            if (args.length < 2) return conn.sendMessage(from, { text: `❌ Format: ${config.prefix}ceknick <kode_game> <id_user> <zone_id>` })
            
            const gameCode = args[0]
            const userId = args[1]
            const zoneId = args[2] || ''

            try {
                await conn.sendMessage(from, { text: '⏳ Mengecek ID...' })
                
                let codeFix = gameCode;
                if(gameCode === 'mobile-legends') codeFix = 'Mobile Legends';
                if(gameCode === 'free-fire') codeFix = 'Free Fire';
                if(gameCode === 'genshin-impact') codeFix = 'Genshin Impact';

                const res = await axios.post(`${API_CONFIG.baseUrl}/api/game`, {
                    api_id: API_CONFIG.api_id,
                    api_key: API_CONFIG.api_key,
                    signature: signature,
                    user_id: userId,
                    zone_id: zoneId,
                    code: codeFix
                })

                if (res.data.status) {
                    // Struktur data respon validasi biasanya res.data.data
                    const d = res.data.data || res.data;
                    await conn.sendMessage(from, { text: `✅ *ID DITEMUKAN*\n\nGame: ${d.game}\nNick: ${d.username}\nID: ${d.user_id} ${d.zone_id || ''}` })
                } else {
                    await conn.sendMessage(from, { text: `❌ ID Tidak Ditemukan / Salah Game Code.` })
                }
            } catch (e) {
                console.error(e)
                await conn.sendMessage(from, { text: '❌ Gagal validasi ID.' })
            }
            break

        // === 4. ORDER PRODUK ===
        case 'order':
        case 'beli':
            if (args.length < 2) return conn.sendMessage(from, { text: `❌ Format: ${config.prefix}order <id_layanan> <id_tujuan> <server_id>` })
            
            const serviceId = args[0]
            const targetId = args[1]
            const serverId = args[2] || ''
            
            try {
                // Cek Layanan & Harga Dulu
                const cekLayanan = await axios.post(`${API_CONFIG.baseUrl}/api/service`, {
                    api_id: API_CONFIG.api_id,
                    api_key: API_CONFIG.api_key,
                    signature: signature
                })

                // Fix parsing array untuk order juga
                let rawData = cekLayanan.data;
                if (rawData.data && Array.isArray(rawData.data)) rawData = rawData.data;
                if (!Array.isArray(rawData)) return conn.sendMessage(from, {text: '❌ Gagal mengambil data layanan server.'});

                const item = rawData.find(x => x.id == serviceId || x.service_id == serviceId)
                if (!item) return conn.sendMessage(from, { text: '❌ ID Layanan salah / tidak ditemukan.' })
                if (item.status !== 'aktif') return conn.sendMessage(from, { text: '❌ Layanan sedang gangguan.' })

                const modal = parseInt(item.harga.basic)
                const hargaJual = modal + 500 // Margin Profit

                if (user.balance < hargaJual) return conn.sendMessage(from, { text: `❌ Saldo kurang! Harga: ${toRupiah(hargaJual)}\nSaldo: ${toRupiah(user.balance)}` })

                await conn.sendMessage(from, { text: '⏳ Memproses pesanan...' })

                // Eksekusi Order
                const resOrder = await axios.post(`${API_CONFIG.baseUrl}/api/order`, {
                    api_id: API_CONFIG.api_id,
                    api_key: API_CONFIG.api_key,
                    signature: signature,
                    service_id: serviceId,
                    target_id: targetId,
                    target_server: serverId
                })

                if (resOrder.data.status) {
                    // Potong Saldo User
                    user.balance -= hargaJual
                    await db.write()

                    const d = resOrder.data.data
                    let sukses = `✅ *ORDER BERHASIL*\n\n`
                    sukses += `📦 Item: ${d.nama_layanan || item.nama_layanan}\n`
                    sukses += `🎯 Target: ${d.target_id} ${d.target_server || ''}\n`
                    sukses += `🧾 Trx ID: ${d.order_id || d.id_order}\n` // Sesuaikan field
                    sukses += `📊 Status: ${d.status}\n`
                    sukses += `💰 Harga: ${toRupiah(hargaJual)}\n`
                    sukses += `💳 Sisa Saldo: ${toRupiah(user.balance)}\n\n`
                    sukses += `_Pesanan sedang diproses sistem._`
                    
                    await conn.sendMessage(from, { text: sukses })
                } else {
                    await conn.sendMessage(from, { text: `❌ Gagal Order: ${resOrder.data.msg || 'Unknown Error'}` })
                }

            } catch (e) {
                console.error(e)
                await conn.sendMessage(from, { text: '❌ Terjadi kesalahan sistem saat order.' })
            }
            break

        // === 5. CEK STATUS TRANSAKSI ===
        case 'status':
        case 'cekstatus':
            if (!args[0]) return conn.sendMessage(from, { text: `❌ Masukkan Trx ID / Order ID.` })
            
            try {
                const res = await axios.post(`${API_CONFIG.baseUrl}/api/status`, {
                    api_id: API_CONFIG.api_id,
                    api_key: API_CONFIG.api_key,
                    signature: signature,
                    order_id: args[0]
                })

                if (res.data.status) {
                    const d = res.data.data
                    await conn.sendMessage(from, { text: `📊 *STATUS TRANSAKSI*\n\n🆔 Trx ID: ${d.order_id}\n✨ Status: ${d.status}\n📝 SN/Catatan: ${d.note || '-'}` })
                } else {
                    await conn.sendMessage(from, { text: '❌ Transaksi tidak ditemukan.' })
                }
            } catch (e) {
                await conn.sendMessage(from, { text: '❌ Gagal cek status.' })
            }
            break

        // === 6. DEPOSIT SALDO (NEW) ===
        case 'deposit':
        case 'isi':
            if (!args[0]) return conn.sendMessage(from, { text: `❌ Masukkan nominal!\nContoh: ${config.prefix}deposit 10000` })
            
            const nominal = parseInt(args[0].replace(/[^0-9]/g, ''))
            if (nominal < 1000) return conn.sendMessage(from, { text: '❌ Minimal deposit Rp 1.000' })

            try {
                await conn.sendMessage(from, { text: '⏳ Membuat tagihan QRIS...' })
                
                const reffId = `DEP-${Date.now()}` 
                const signDepo = createSignature(API_CONFIG.api_id + API_CONFIG.api_key + reffId)

                const res = await axios.post(`${API_CONFIG.baseUrl}/api/payment`, {
                    api_id: API_CONFIG.api_id,
                    api_key: API_CONFIG.api_key,
                    signature: signDepo,
                    reff_id: reffId,
                    nominal: nominal,
                    kode_bank: 'SP' 
                })

                if (res.data.success || res.data.status) {
                    const d = res.data.data
                    
                    if(!user.deposit) user.deposit = []
                    user.deposit.push({
                        reff_id: reffId,
                        amount: d.total_diterima, 
                        pay_amount: d.total_bayar,
                        status: 'Unpaid',
                        date: new Date()
                    })
                    await db.write()

                    let txt = `💳 *DEPOSIT SALDO*\n\n`
                    txt += `💵 Nominal: ${toRupiah(d.total_diterima)}\n`
                    txt += `💸 Total Bayar: ${toRupiah(d.total_bayar)} (Inc. Fee)\n`
                    txt += `🆔 Reff ID: ${reffId}\n\n`
                    txt += `Silakan scan/klik link QRIS di bawah ini untuk membayar.\n`
                    txt += `🔗 Link: ${d.kode_pembayaran || d.qr_link}`

                    await conn.sendMessage(from, { text: txt })
                } else {
                    await conn.sendMessage(from, { text: '❌ Gagal membuat pembayaran.' })
                }

            } catch (e) {
                console.error(e)
                await conn.sendMessage(from, { text: '❌ Gagal request deposit.' })
            }
            break
            
        // === 7. CEK STATUS DEPOSIT MANUAL ===
        case 'cekdepo':
            if (!args[0]) return conn.sendMessage(from, { text: `❌ Masukkan Reff ID deposit.` })
            const checkReff = args[0]
            const signCek = createSignature(API_CONFIG.api_id + API_CONFIG.api_key)

            try {
                const res = await axios.post(`${API_CONFIG.baseUrl}/api/status-payment`, {
                    api_id: API_CONFIG.api_id,
                    api_key: API_CONFIG.api_key,
                    signature: signCek,
                    reff_id: checkReff
                })

                if(res.data.status) {
                    const d = res.data.data
                    await conn.sendMessage(from, { text: `📊 *STATUS DEPOSIT*\n\nID: ${d.reff_id}\nStatus: ${d.status}\nBayar: ${d.total_bayar}` })
                    
                    if (d.status === 'Paid') {
                         const depIdx = user.deposit.findIndex(x => x.reff_id === checkReff && x.status === 'Unpaid')
                         if (depIdx !== -1) {
                             user.balance += parseInt(d.total_diterima)
                             user.deposit[depIdx].status = 'Paid'
                             await db.write()
                             await conn.sendMessage(from, { text: '✅ Saldo berhasil ditambahkan!' })
                         }
                    }
                }
            } catch (e) {
                await conn.sendMessage(from, { text: '❌ Gagal cek deposit.' })
            }
            break
    }
}

module.exports = topup
