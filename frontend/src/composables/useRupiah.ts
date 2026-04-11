// composables/useRupiah.ts
export const useRupiah = () => {
  const formatRupiah = (value: number): string => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0,
    }).format(value)
  }

  const parseRupiah = (value: string): number => {
    return Number(value.replace(/[^0-9]/g, ''))
  }

  return { formatRupiah, parseRupiah }
}