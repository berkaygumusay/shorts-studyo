#!/usr/bin/perl
# TERM sayar (işaret dosyasına her TERM için bir satır); ilk TERM'den 2 sn sonra çıkar. Bash TERM'leri birleştirir
# (3.2'de bekleyen sinyal tek sayılır); perl her birini sayar, bu yüzden çift iletim burada görünür.
# Kullanım: sayac-sunucu.pl <işaret-dosyası>
use strict; use warnings;
my $isaret = $ARGV[0];
my $bitir = 0;
$SIG{TERM} = sub { open(my $f, '>>', $isaret) or die; print $f "t\n"; close $f; $bitir ||= time + 2; };
$| = 1;
print "http://127.0.0.1:4317/?b=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef\n";
while (!$bitir || time < $bitir) { select(undef, undef, undef, 0.05); }
exit 0;
