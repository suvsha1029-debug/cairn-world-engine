// Freestanding C++20 smoke test and bounded integer-throughput workload.
extern "C" unsigned probe(unsigned x, unsigned n) {
    for(unsigned i=0;i<n;++i){x^=x>>15;x*=0x2c1b3c6du;x^=x>>12;x*=0x297a2d39u;}
    return x;
}
